const express = require('express');
const router = express.Router();

const pool = require('../config/db');
const transporter = require('../config/mailer');
const { updateRentCounts } = require('../utils/helpers');

// 1. API Endpoint pro FullCalendar (vrátí události z databáze do kalendáře)
router.get('/', async (req, res) => {
    try {
        const includeUnpublished = req.query.includeUnpublished === '1';

        const query = includeUnpublished
            ? `
                SELECT e.id,
                    COALESCE(e.draft_title, e.title) AS title,
                    COALESCE(e.draft_start, e.start) AS start,
                    COALESCE(e.draft_end, e.end) AS end,
                    COALESCE(e.draft_type, e.type) AS type,
                    e.is_published,
                    IF(r.id IS NOT NULL, 1, 0) AS booked,
                    r.school_name,
                    r.name AS client_name,
                    r.surname AS client_surname,
                    r.phone AS client_phone,
                    r.email AS client_email
                FROM events e
                LEFT JOIN reservations r ON e.id = r.event_id AND r.pending_delete = 0
                WHERE e.pending_delete = 0
            `
            : `
                SELECT e.id, e.title, e.start, e.end, e.type, e.is_published,
                    IF(r.id IS NOT NULL, 1, 0) AS booked,
                    r.school_name,
                    r.name AS client_name,
                    r.surname AS client_surname,
                    r.phone AS client_phone,
                    r.email AS client_email
                FROM events e
                LEFT JOIN reservations r ON e.id = r.event_id
                WHERE e.is_published = 1
            `;

        const [rows] = await pool.query(query);

        const formattedRows = rows.map(row => {
            let displayTitle = row.title;

            if (row.booked) {
                if (row.type === 'school') {
                    displayTitle = row.school_name || 'Obsazeno (škola)';
                } else {
                    displayTitle = `Obsazeno: ${row.client_surname}`;
                }
            } else if (row.type === 'school') {
                displayTitle = 'Pronájem pro školy';
            }

            return {
                id: row.id,
                title: displayTitle,
                start: row.start,
                end: row.end,
                extendedProps: {
                    type: row.type,
                    booked: row.booked === 1,
                    school_name: row.school_name,
                    client_name: row.client_name,
                    client_surname: row.client_surname,
                    client_phone: row.client_phone,
                    client_email: row.client_email,
                    is_published: row.is_published === 1
                }
            };
        });

        res.json(formattedRows);
    } catch (err) {
        console.error("Chyba při načítání událostí:", err);
        res.status(500).json({ error: "Chyba serveru" });
    }
});

// 2. Vytvoření nové události a rezervace
router.post('/', async (req, res) => {
    try {
        const {
            title,
            start,
            end,
            type,
            school_name,
            name,
            surname,
            phone,
            email,
            repeat = 'none',
            repeatUntil = null
        } = req.body;

        const occurrences = generateOccurrences(start, end, repeat, repeatUntil);

        if (occurrences.length === 0) {
            return res.json({
                success: false,
                error: "Neplatný časový rozsah nebo datum ukončení opakování."
            });
        }

        let createdCount = 0;
        let skippedCount = 0;

        const hasSchoolBooking = type === 'school' && school_name && school_name.trim() !== '';
        const hasPrivateBooking = surname && surname.trim() !== '';

        for (const slot of occurrences) {
            const [overlapping] = await pool.query(
                "SELECT id FROM events WHERE pending_delete = 0 AND start < ? AND end > ?",
                [slot.end, slot.start]
            );

            if (overlapping.length > 0) {
                skippedCount++;
                continue;
            }

            const [result] = await pool.query(
                "INSERT INTO events (title, start, end, type, is_published) VALUES (?, ?, ?, ?, 0)",
                [title, slot.start, slot.end, type]
            );
            const eventId = result.insertId;

            if (hasSchoolBooking || hasPrivateBooking) {
                await pool.query(
                    "INSERT INTO reservations (event_id, school_name, name, surname, email, phone, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [
                        eventId,
                        hasSchoolBooking ? school_name.trim() : null,
                        name || '',
                        surname || '',
                        email || '',
                        phone || '',
                        slot.start
                    ]
                );
            }

            createdCount++;
        }

        if (createdCount === 0) {
            return res.json({
                success: false,
                error: repeat === 'none'
                    ? "Zvolený termín se překrývá s jinou událostí!"
                    : "Všechny zvolené termíny se překrývají s již existujícími událostmi!"
            });
        }

        await updateRentCounts();

        let message = "Nová událost byla úspěšně vytvořena.";
        if (repeat !== 'none') {
            message = `Vytvořeno ${createdCount} opakujících se událostí.`;
            if (skippedCount > 0) {
                message += ` (${skippedCount} termínů přeskočeno kvůli kolizi.)`;
            }
        }

        res.json({ success: true, message, createdCount, skippedCount });
    } catch (err) {
        console.error("Chyba při vkládání událostí:", err);
        res.status(500).json({ error: "Chyba serveru při ukládání" });
    }
});

// 3. Úprava existující události
router.put('/:id', async (req, res) => {
    try {
        const eventId = req.params.id;
        const { title, start, end, type, school_name, name, surname, phone, email, date } = req.body;

        const [overlapping] = await pool.query(
            `SELECT id FROM events
             WHERE id != ?
               AND pending_delete = 0
               AND COALESCE(draft_start, start) < ?
               AND COALESCE(draft_end, end) > ?`,
            [eventId, end, start]
        );

        if (overlapping.length > 0) {
            return res.json({ success: false, error: "Zvolený termín se překrývá s jinou událostí!" });
        }

        const [currentRows] = await pool.query(
            "SELECT is_published FROM events WHERE id = ?",
            [eventId]
        );

        if (currentRows.length === 0) {
            return res.status(404).json({ success: false, error: "Událost nenalezena" });
        }

        if (currentRows[0].is_published === 1) {
            // Už je zveřejněná -> uživatel dál vidí starou verzi, nová se uloží jako draft pro admina
            await pool.query(
                "UPDATE events SET draft_title = ?, draft_start = ?, draft_end = ?, draft_type = ? WHERE id = ?",
                [title, start, end, type, eventId]
            );
        } else {
            // Ještě nebyla zveřejněná -> přepíšeme rovnou hlavní sloupce (is_published zůstává 0)
            await pool.query(
                "UPDATE events SET title = ?, start = ?, end = ?, type = ? WHERE id = ?",
                [title, start, end, type, eventId]
            );
        }

        const [existingRes] = await pool.query("SELECT id FROM reservations WHERE event_id = ?", [eventId]);

        const hasSchoolBooking = type === 'school' && school_name && school_name.trim() !== '';
        const hasPrivateBooking = type === 'booked' || (type === 'rent' && surname && surname.trim() !== '');

        if (hasSchoolBooking || hasPrivateBooking) {
            if (existingRes.length > 0) {
                await pool.query(
                    "UPDATE reservations SET school_name = ?, name = ?, surname = ?, email = ?, phone = ?, date = ?, pending_delete = 0 WHERE event_id = ?",
                    [
                        hasSchoolBooking ? school_name.trim() : null,
                        name || '',
                        surname || '',
                        email || '',
                        phone || '',
                        date || start,
                        eventId
                    ]
                );
            } else {
                await pool.query(
                    "INSERT INTO reservations (event_id, school_name, name, surname, email, phone, date) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    [
                        eventId,
                        hasSchoolBooking ? school_name.trim() : null,
                        name || '',
                        surname || '',
                        email || '',
                        phone || '',
                        date || start
                    ]
                );
            }
        } else {
            // Pokud admin přepnul zpět na volný "Pronájem pro školy" nebo volný pronájem, rezervaci smaže
            await pool.query("DELETE FROM reservations WHERE event_id = ?", [eventId]);
        }

        await updateRentCounts();

        res.json({ success: true, message: "Událost a rezervace byla aktualizována" });
    } catch (err) {
        console.error("Chyba při aktualizaci události:", err);
        res.status(500).json({ error: "Chyba serveru" });
    }
});

// 4. Smazání eventu
router.delete('/:id', async (req, res) => {
    try {
        const eventId = req.params.id;
        await pool.query(
            "UPDATE events SET pending_delete = 1 WHERE id = ?",
            [eventId]
        );
        await updateRentCounts();
        res.json({ success: true, message: "Událost byla označna ke smazání" });
    } catch (err) {
        console.error("Chyba při mazání události:", err);
        res.status(500).json({ error: "Chyba serveru" });
    }
});

// akce po tlačítko update 
router.post('/publish-schedule', async (req, res) => {
    try {
        const { limitDate } = req.body;

        if (!limitDate) {
            return res.status(400).json({ success: false, error: "Chybí limitDate" });
        }

        await pool.query(
            "UPDATE setting SET calendar_end_time = ? WHERE id = 1",
            [limitDate]
        );

        await pool.query(
            "DELETE FROM events WHERE pending_delete = 1"
        );

        await pool.query(
            "DELETE FROM reservations WHERE pending_delete = 1"
        );

        await pool.query(
            `UPDATE events
             SET
                 title = COALESCE(draft_title, title),
                 start = COALESCE(draft_start, start),
                 end = COALESCE(draft_end, end),
                 type = COALESCE(draft_type, type),
                 draft_title = NULL,
                 draft_start = NULL,
                 draft_end = NULL,
                 draft_type = NULL,
                 is_published = 1
             WHERE pending_delete = 0
               AND DATE(COALESCE(draft_start, start)) <= ?`,
            [limitDate]
        );

        await updateRentCounts();

        res.json({ success: true, limitDate });
    } catch (err) {
        console.error("Chyba při zveřejňování rozpisu:", err);
        res.status(500).json({ error: "Chyba serveru" });
    }
});

router.post('/discard-changes', async (req, res) => {
    try {
        // 1. Smaže případné rezervace navázané na ještě nezveřejněné události
        await pool.query(`
            DELETE FROM reservations
            WHERE event_id IN (SELECT id FROM events WHERE is_published = 0)
        `);

        // 2. Smaže nově přidané, ale ještě nezveřejněné události
        await pool.query("DELETE FROM events WHERE is_published = 0");

        // 3. Obnoví události označené ke smazání
        await pool.query("UPDATE events SET pending_delete = 0 WHERE pending_delete = 1");

        await pool.query("UPDATE reservations SET pending_delete = 0 WHERE pending_delete = 1");

        // 4. Zahodí nepublikované úpravy u již zveřejněných událostí
        await pool.query(`
            UPDATE events
            SET
                draft_title = NULL,
                draft_start = NULL,
                draft_end = NULL,
                draft_type = NULL
            WHERE is_published = 1
        `);

        await updateRentCounts();

        res.json({ success: true });
    } catch (err) {
        console.error("Chyba při rušení nepublikovaných změn:", err);
        res.status(500).json({ success: false, error: "Chyba serveru" });
    }
});

router.get('/pending-status', async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT COUNT(*) AS pendingCount
            FROM events
            WHERE is_published = 0
               OR pending_delete = 1
               OR draft_title IS NOT NULL
               OR draft_start IS NOT NULL
               OR draft_end IS NOT NULL
               OR draft_type IS NOT NULL
        `);

        const [resRows] = await pool.query(`
            SELECT COUNT(*) AS pendingResCount
            FROM reservations
            WHERE pending_delete = 1
        `);

        const totalPending = rows[0].pendingCount + resRows[0].pendingResCount;

        res.json({
            success: true,
            hasPendingChanges: totalPending > 0
        });
    } catch (err) {
        console.error("Chyba při kontrole nepublikovaných změn:", err);
        res.status(500).json({ success: false, error: "Chyba serveru" });
    }
});

function formatLocalSqlDateTime(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function addMonthsSafe(baseDate, monthsToAdd) {
    const target = new Date(baseDate.getTime());
    const originalDay = target.getDate();
    target.setDate(1);
    target.setMonth(target.getMonth() + monthsToAdd);
    const maxDayInMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(originalDay, maxDayInMonth));
    return target;
}

function generateOccurrences(startStr, endStr, repeat = 'none', repeatUntilStr = null) {
    const startDate = new Date(startStr);
    const endDate = new Date(endStr);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime()) || endDate <= startDate) {
        return [];
    }

    const durationMs = endDate.getTime() - startDate.getTime();

    if (!repeat || repeat === 'none' || !repeatUntilStr) {
        return [{
            start: formatLocalSqlDateTime(startDate),
            end: formatLocalSqlDateTime(endDate)
        }];
    }

    const [uYear, uMonth, uDay] = repeatUntilStr.split('-').map(Number);
    const untilDate = new Date(uYear, uMonth - 1, uDay, 23, 59, 59, 999);

    if (untilDate < startDate) {
        return [];
    }

    const occurrences = [];
    let stepIndex = 0;

    while (true) {
        let currentStart;

        if (repeat === 'daily' || repeat === 'weekdays') {
            currentStart = new Date(startDate.getTime());
            currentStart.setDate(startDate.getDate() + stepIndex);
        } else if (repeat === 'weekly') {
            currentStart = new Date(startDate.getTime());
            currentStart.setDate(startDate.getDate() + stepIndex * 7);
        } else if (repeat === 'monthly') {
            currentStart = addMonthsSafe(startDate, stepIndex);
        } else {
            break;
        }

        if (currentStart > untilDate) break;

        const dayOfWeek = currentStart.getDay(); // 0 = neděle, 6 = sobota
        const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;

        if (repeat !== 'weekdays' || isWeekday) {
            const currentEnd = new Date(currentStart.getTime() + durationMs);
            occurrences.push({
                start: formatLocalSqlDateTime(currentStart),
                end: formatLocalSqlDateTime(currentEnd)
            });
        }

        stepIndex++;
        if (stepIndex > 730) break; // bezpečnostní pojistka (max 2 roky)
    }

    return occurrences;
}

module.exports = router;