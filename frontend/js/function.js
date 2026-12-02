// otevření modalu
function openModal(start, end) {
    modal.style.display = "flex";
    document.body.classList.add("no-scroll");

    document.querySelector(".rezervation_formular").style.display = "flex";
    document.querySelector(".submit_message").style.display = "none";
    document.getElementById("error_message").style.display = "none";
    document.getElementById("rezervationForm").reset();

    const s = new Date(start);
    const e = new Date(end);

    const startTime =
        s.getHours().toString().padStart(2, "0") + ":" +
        s.getMinutes().toString().padStart(2, "0");

    const endTime =
        e.getHours().toString().padStart(2, "0") + ":" +
        e.getMinutes().toString().padStart(2, "0");

    const dateText =
        s.getDate() + "." +
        (s.getMonth() + 1) + "." +
        s.getFullYear();

    document.getElementById("selectedDate").textContent =
        dateText + " " + startTime + " - " + endTime;
    document.getElementById("selectedDateInput").value = start;
}

// zavření modalu
function closeModal() {
    modal.style.display = "none";
    document.body.classList.remove("no-scroll");
    modalWindow.classList.remove("active");

    formSubmitButton.disabled = false;
    formSubmitButton.textContent = "Odeslat rezervaci";
}

// plynulé srollování nahoru
function smoothScrollToTop(duration) {
    const startPosition = window.scrollY;
    const startTime = performance.now();

    function animation(currentTime) {
        const elapsedTime = currentTime - startTime;
        const progress = Math.min(elapsedTime / duration, 1);
        const ease = 1 - Math.pow(1 - progress, 3);

        window.scrollTo(0, startPosition * (1 - ease));

        if (progress < 1) {
            requestAnimationFrame(animation);
        }
    }
    requestAnimationFrame(animation);
}

// funkce pro získání jména v 5. pádě kvůli oslovení v potvrzovacím modalu a e-mailu
function getVocative(name) {
    if (!name) return "";
    
    let trimmed = name.trim();
    let lower = trimmed.toLowerCase();
    let lastChar = lower.slice(-1);
    let lastTwo = lower.slice(-2);
    
    // 1. Ženská nebo domácká jména končící na -a (Martina -> Martino, Anna -> Anno, Franta -> Franto)
    if (lastChar === 'a') {
        return trimmed.slice(0, -1) + 'o';
    }
    
    // 2. Mužská jména končící na -ek (Zdeněk -> Zdeňku, Hynek -> Hynku)
    if (lastTwo === 'ek') {
        return trimmed.slice(0, -2) + 'ku';
    }
    
    // 3. Jména končící na měkkou/obojetnou souhlásku (Tomáš -> Tomáši, Aleš -> Aleši)
    if (['ž', 'š', 'č', 'ř', 'c', 'j'].includes(lastChar)) {
        if (lower === 'jiří') return 'Jiří'; // Výjimka
        return trimmed + 'i';
    }
    
    // 4. Jména končící na h, ch, g (Ondřej - ne, ale např. Bohuš... h/ch/g -> u)
    if (['h', 'ch', 'g'].includes(lastChar)) {
        return trimmed + 'u';
    }
    
    // 5. Ostatní souhlásky (Filip -> Filipe, Petr -> Petře, Martin -> Martine, Pavel -> Pavle)
    const consonants = ['b', 'd', 'f', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z'];
    if (consonants.includes(lastChar)) {
        return trimmed + 'e';
    }
    
    // Výchozí fallback, pokud by jméno nespadalo do žádné pravidla
    return trimmed;
}

// formátování datumu z ISO formátu na formát datum-čas
function formatEmailDate(dateString) {
    if (!dateString) return '';
    const d = new Date(dateString);
    
    const hours = d.getHours().toString().padStart(2, "0");
    const minutes = d.getMinutes().toString().padStart(2, "0");
    
    const dateText = 
        d.getDate() + "." + 
        (d.getMonth() + 1) + "." + 
        d.getFullYear();

    return `${dateText} ${hours}:${minutes}`;
}

/*
    ADMIN PANEL
*/

// aktualizuje počet nepřečtených zpráv
function updateUnreadBadge() {
    fetch('/api/reservations/unread-count')
    .then(response => response.json())
    .then(data => {
        const badge = document.getElementById('unreadMessagesIcon');
        if (!badge) return;

        if (data.unreadCount > 0) {
            badge.textContent = data.unreadCount;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    })
    .catch(err => console.error("Chyba při načítání počtu nepřečtených:", err));
}

// ošetření vstupů, které se načítají v html(inbox)
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// načtení zpráv z tabulky reservations pro inbox
function loadMessages() {
    fetch('/api/reservations')
    .then(response => response.json())
    .then(messages => {
        const container = document.getElementById('messagesContainer');
        container.innerHTML = '';

        if (messages.length === 0) {
            container.innerHTML = '<p>Žádné zprávy v inboxu.</p>';
            return;
        }

        messages.forEach(msg => {
            const messageDiv = document.createElement('div');
            messageDiv.classList.add('one_message');

            if (msg.is_read === 0) {
                messageDiv.classList.add('unread');
            }

            const formattedDate = formatEmailDate(msg.date);

            let formattedDateOnly = '';
            let formattedTimeOnly = '';
            if (msg.created_at) {
                const createdObj = new Date(msg.created_at);
                formattedDateOnly = createdObj.toLocaleDateString('cs-CZ', {
                    day: 'numeric',
                    month: 'numeric',
                    year: 'numeric'
                });
                formattedTimeOnly = createdObj.toLocaleTimeString('cs-CZ', {
                    hour: '2-digit',
                    minute: '2-digit'
                });
            }

            messageDiv.innerHTML = `
                <div class="message_preview">
                    <div class="message_datetime">
                        <span class="message_date">${escapeHtml(formattedDateOnly)}</span>
                        <span class="message_time">${escapeHtml(formattedTimeOnly)}</span>
                    </div>
                    <span class="message_subject">Potvrzení rezervace</span>
                    <span class="message_body">${escapeHtml(msg.name)} ${escapeHtml(msg.surname)}</span>
                    <span class="client_email">${escapeHtml(msg.email)}</span>
                    <a class="trashCan box_glass_effect_red small-action-button" href="#" title="Smazat zprávu"><i class="fa-solid fa-trash-can"></i></a>
                </div>
                <div class="message_details">
                    <p><strong>Jméno a příjmení:</strong> ${escapeHtml(msg.name)} ${escapeHtml(msg.surname)}</p>
                    <p><strong>E-mail:</strong> ${escapeHtml(msg.email)}</p>
                    <p><strong>Telefon:</strong> ${escapeHtml(msg.phone || 'Neuvedeno')}</p>
                    <p><strong>Rezervovaný termín:</strong> ${escapeHtml(formattedDate)}</p>
                    <p><strong>Poznámka:</strong> ${escapeHtml(msg.note || 'Žádná poznámka')}</p>
                </div>
            `;

            const trashBtn = messageDiv.querySelector('.trashCan');
            trashBtn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();

                fetch(`/api/reservations/${msg.id}/hide`, {
                    method: 'PATCH'
                })
                .then(response => response.json())
                .then(result => {
                    if (result.success) {
                        messageDiv.remove();
                        
                        if (typeof updateUnreadBadge === 'function') {
                            updateUnreadBadge();
                        }

                        if (container.children.length === 0) {
                            container.innerHTML = '<p>Žádné zprávy v inboxu.</p>';
                        }
                    }
                })
                .catch(err => console.error("Chyba při skrývání zprávy:", err));
            });

            messageDiv.addEventListener('click', function(e) {
                this.classList.toggle('expanded');

                if (this.classList.contains('unread')) {
                    this.classList.remove('unread');

                    fetch(`/api/reservations/${msg.id}/read`, {
                        method: 'PATCH'
                    })
                    .then(response => response.json())
                    .then(result => {
                        updateUnreadBadge()
                    })
                    .catch(err => console.error("Chyba při označování zprávy jako přečtené:", err));
                }
            });
            container.appendChild(messageDiv);
        });
    })
    .catch(err => console.error("Chyba při načítání zpráv:", err));
}

// resetuje formulář do výchozího stavu pro přidání nové události
function resetFormMode() {
    currentEditingId = null;
    DOM.adminEventsForm.reset();
    DOM.clientInfo.forEach(element => {
        element.classList.remove("active");
    })
    DOM.schoolInfo.forEach(element => {
        element.classList.remove("active");
    })

    if (DOM.repeatGroup) DOM.repeatGroup.style.display = "flex";
    if (DOM.repeatUntilGroup) DOM.repeatUntilGroup.style.display = "none";
    if (DOM.eventRepeatUntil) DOM.eventRepeatUntil.required = false;
    
    DOM.deleteBtn.style.display = "none";
    DOM.cancelBtn.style.display = "none";
    DOM.submitBtn.title = "Přidat událost";
}

// formátování telefonního čísla
function setupPhoneFormatters() {
    document.addEventListener("input", function (e) {
        if (e.target && e.target.classList.contains("phone-input")) {
            let cleaned = e.target.value.replace(/\D/g, "");

            if (cleaned.length > 9) {
                cleaned = cleaned.substring(0, 9);
            }

            let formatted = "";
            if (cleaned.length > 0) {
                formatted = cleaned.substring(0, 3);
            }
            if (cleaned.length > 3) {
                formatted += " " + cleaned.substring(3, 6);
            }
            if (cleaned.length > 6) {
                formatted += " " + cleaned.substring(6, 9);
            }

            e.target.value = formatted;
        }
    });
}

// formátování jména a příjmení - odstranění čísel a speciálních znaků
function setupNameFormatters() {
    document.addEventListener("input", function (e) {
        if (e.target && e.target.classList.contains("name-input")) {
            e.target.value = e.target.value.replace(/[^a-zA-ZáčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ\s]/g, "");
        }
    });
}

// zobrazení chybové nebo úspěšné hlášky při formulářích
function showFormMessage(formElement, text, isSuccess = true) {
    const existingMsg = formElement.querySelector('.dynamic-form-message');
    if (existingMsg) {
        existingMsg.remove();
    }
    
    const msgEl = document.createElement('div');
    msgEl.className = `dynamic-form-message ${isSuccess ? 'success' : 'error'} text`;
    msgEl.textContent = text;

    formElement.appendChild(msgEl);

    setTimeout(() => {
        msgEl.style.opacity = '0';
        setTimeout(() => {
            msgEl.remove();
        }, 300); 
    }, 2000);
}

// přidá jeden den k datu, aby se správně zobrazoval konec události v kalendáři
function addOneDay(dateStr) {
    if (!dateStr) return undefined;
    const cleanDate = String(dateStr).split('T')[0];
    const [year, month, day] = cleanDate.split('-').map(Number);

    const nextDay = new Date(year, month - 1, day + 1);
    const y = nextDay.getFullYear();
    const m = String(nextDay.getMonth() + 1).padStart(2, '0');
    const d = String(nextDay.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
}