const DOM = {
    // navigace v menu
    get menuArrow() {return document.getElementById("adminMenuArrow");},
    get menuArrowIn() {return document.querySelector("#adminMenuArrow i");},
    get menuWrapper() {return document.getElementById("adminMenuWrapper");},
    get menuSlideToggle() {return document.getElementById("menuSlideToggle");},

    // ikony v menu
    get dashboardIcon() {return document.getElementById("dashboardIcon");},
    get eventsIcon() {return document.getElementById("eventsIcon");},
    get reservationsIcon() {return document.getElementById("reservationsIcon");},
    get inboxIcon() {return document.getElementById("inboxIcon");},
    get customersIcon() {return document.getElementById("customersIcon");},
    get adminUserIcon() {return document.getElementById("adminUserIcon");},
    get editIcon() {return document.getElementById("editIcon");},

    // obsah jednotlivých sekcí
    get dashboardContent() { return document.getElementById("dashboard"); },
    get eventsContent() { return document.getElementById("events"); },
    get reservationsContent() { return document.getElementById("reservations"); },
    get inboxContent() { return document.getElementById("inbox"); },
    get customersContent() { return document.getElementById("customers"); },
    get adminUserContent() { return document.getElementById("admin"); },
    get allContents() { return document.querySelectorAll("#adminContent .content"); },
    get adminContent() { return document.getElementById("adminContent"); },

    // Formulář událostí a tlačítka
    get adminEventsForm() { return document.getElementById("insertEventsForm"); },
    get adminRefreshArrow() { return document.getElementById("adminRefreshArrow"); },
    get deleteBtn() { return document.getElementById("deleteBtn"); },
    get cancelBtn() { return document.getElementById("cancelBtn"); },
    get submitBtn() { return document.getElementById("submitBtn"); },
    get publishBtn() { return document.getElementById("publishBtn"); },

    // Inputy formuláře událostí
    get eventTitle() { return document.getElementById("eventTitle"); },
    get eventStart() { return document.getElementById("eventStart"); },
    get eventEnd() { return document.getElementById("eventEnd"); },
    get bookedClientName() { return document.getElementById("bookedClientName"); },
    get clientInfo() { return document.querySelectorAll(".clientInfo"); },
    get adminBookedClientName() { return document.getElementById("adminBookedClientName"); },
    get adminBookedClientSurname() { return document.getElementById("adminBookedClientSurname"); },
    get adminBookedClientTel() { return document.getElementById("adminBookedClientTel"); },
    get adminBookedClientEmail() { return document.getElementById("adminBookedClientEmail"); },

    get schoolInfo() { return document.querySelectorAll(".schoolInfo"); },
    get adminSchoolName() { return document.getElementById("adminSchoolName"); },

    // Dashboard a filtry
    get limitDateInput() { return document.getElementById("limitDate"); },
    get dashboardLimitDate() { return document.getElementById("endEventsDate"); },
    get chartStartDate() { return document.getElementById("chartStartDate"); },
    get chartEndDate() { return document.getElementById("chartEndDate"); },
    get filterSeason() { return document.getElementById("filterSeason"); },
    get filterMonth() { return document.getElementById("filterMonth"); },
    get filterChartsBtn() { return document.getElementById("filterChartsBtn"); },

    // Ostatní formuláře (heslo, obsah)
    get changePasswordForm() { return document.getElementById("changePasswordForm"); },
    get editContentForm() { return document.getElementById("editContentForm"); },
    get changePasswordFormSubmitContainer() { return document.getElementById("changePasswordFormSubmitContainer"); },
    get editContent() { return document.getElementById("edit"); },

    get passwordEyeIcon() { return document.querySelectorAll(".password-eye-icon")},
    get listContainer() { return document.getElementById("reservationsList")},

    // opakovací tlačítko v přidávacím formuláři
    get repeatGroup() { return document.getElementById("repeatGroup"); },
    get eventRepeat() { return document.getElementById("eventRepeat"); },
    get repeatUntilGroup() { return document.getElementById("repeatUntilGroup"); },
    get eventRepeatUntil() { return document.getElementById("eventRepeatUntil"); }
};

const today = new Date().toISOString().split('T')[0];
let savedLimitDate = null;
let calendar;
let calendarInitialized = false;
let currentEditingId = null;
let currentEventIsBooked = false;

const greenColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--green-color-lighter')
    .trim();

const redColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--red-color-lighter')
    .trim() || '#dc3545';

const blueColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--blue-color-lighter')
    .trim();

const yellowColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--yellow-color-lighter')
    .trim();

if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
}

document.addEventListener("DOMContentLoaded", () => {
    /*
        * Obecné
    */
    // Aktualizace počtu nepřečtených zpráv
    updateUnreadBadge();

    setupPhoneFormatters();
    setupNameFormatters();


    // vysunutí meníčka v levém admin panelu po kliknutí na šipku + (otočení šipky animací)
    DOM.menuArrow.addEventListener("click", (e) => {
        e.preventDefault();
        DOM.menuArrowIn.classList.toggle("active");
        DOM.menuWrapper.classList.toggle("active");
    })

    // logika animovaného otáčení refresh šipky v content části admin panelu
    let currentRotation = 0;
    DOM.adminRefreshArrow.addEventListener("click", (e) => {
        e.preventDefault();
        
        currentRotation -= 360;
        DOM.adminRefreshArrow.style.transform = `rotate(${currentRotation}deg)`;
        setTimeout(() => {
            window.location.reload();
        }, 200);
    })

    // Přepínání menu v levém admin panelu (schování/zobrazení)
    const mobileMenuQuery = window.matchMedia("(max-width: 568px)");

    function syncMobileSidebarState(e) {
        if (!DOM.menuWrapper) return;
        DOM.menuWrapper.classList.toggle("menu-collapsed", e.matches);
    }

    syncMobileSidebarState(mobileMenuQuery);
    mobileMenuQuery.addEventListener("change", syncMobileSidebarState);

    if (DOM.menuSlideToggle && DOM.menuWrapper) {
        DOM.menuSlideToggle.addEventListener("click", () => {
            DOM.menuWrapper.classList.toggle("menu-collapsed");
        });
    }

    // Načtení limitDate z backendu a nastavení do inputu a dashboardu
    // V DOMContentLoaded:
    fetch('/api/setting')
    .then(response => response.json())
    .then(data => {
        if (data.success) {
            if (data.limitDate) {
                savedLimitDate = String(data.limitDate).split('T')[0];

                const dashboardLimitDate = DOM.dashboardLimitDate || document.getElementById("endEventsDate");
                const limitDateInput = DOM.limitDateInput || document.getElementById("limitDate");

                if (dashboardLimitDate) {
                    dashboardLimitDate.textContent = formatCzechDate(savedLimitDate);
                }
                if (limitDateInput) {
                    limitDateInput.value = savedLimitDate;
                }
            }
            refreshLimitPreviewFromCalendar();
        }
    })
    .catch(error => console.error('Chyba při načítání nastavení:', error));

    // když je v URL hashtag, zobrazí se odpovídající sekce
    const currentHash = window.location.hash.substring(1);
    const targetItem = currentHash
        ? navItems.find(item => item.content && item.content.id === currentHash)
        : null;

    if (targetItem) {
        showSection(targetItem);
    } else {
        const defaultItem = navItems.find(item => item.content && item.content.id === 'dashboard') || navItems[0];
        if (defaultItem) {
            showSection(defaultItem);
        }
    }

    // pokud v URL žádný hashtag není, otevře se dashboard nebo první položka
    const defaultItem = navItems.find(item => item.content && item.content.id === 'dashboard') || navItems[0];
    if (defaultItem) {
        showSection(defaultItem);
    }

    /**
     * Dashboard
    */
    // filtry pro grafy - inputy a selecty
    const startInput = DOM.chartStartDate;
    const endInput = DOM.chartEndDate;
    const seasonSelect = DOM.filterSeason;
    const monthSelect = DOM.filterMonth;

    // pokud admin změní sezónu nebo měsíc, vymažou se ruční datumy v inputech
    [seasonSelect, monthSelect].forEach(element => {
        if (element) {
            element.addEventListener('change', () => {
                if (startInput) startInput.value = '';
                if (endInput) endInput.value = '';
            });
        }
    });

    // pokud admin začne vybírat ruční datum vymaže se sezóna a měsíc
    [startInput, endInput].forEach(element => {
        if (element) {
            element.addEventListener('change', () => {
                if (seasonSelect) seasonSelect.value = '';
                if (monthSelect) monthSelect.value = '';
            });
        }
    });

    // filtrační tlačítko pro grafy - po kliknutí se načtou grafy s novými parametry
    DOM.filterChartsBtn.addEventListener('click', (e) => {
        e.preventDefault();

        const queryParams = getChartDateRangeParams();
        if (queryParams === null) {
            return;
        }
        initDashboard();
    });

    /*
    * Inbox
    */
   setInterval(() => {
        const hasExpandedMessage = document.querySelector('.one_message.expanded');
        if(!hasExpandedMessage) {
            loadMessages();
            updateUnreadBadge();
        }
    }, 5000);

    
});

/**
 * 
 * DASHBOARD
 **/
function getChartDateRangeParams() {
    const startInput = DOM.chartStartDate;
    const endInput = DOM.chartEndDate;
    const seasonSelect = DOM.filterSeason;
    const monthSelect = DOM.filterMonth;

    const startVal = startInput?.value || '';
    const endVal = endInput?.value || '';
    const seasonVal = seasonSelect?.value || '';
    const monthVal = monthSelect?.value || '';

    let startDate = '';
    let endDate = '';

    // 1. PRIORITA: Sezóna / Měsíc (zůstávají vybrané a zároveň doplní Od – Do)
    if (seasonVal || monthVal) {
        if (monthVal && !seasonVal) {
            alert('Prosím vyberte nejdříve sezónu, ke které chcete měsíc filtrovat.');
            return null;
        }

        const [startYearStr, endYearStr] = seasonVal.split('/');
        const startYear = parseInt(startYearStr, 10);
        const endYear = parseInt(endYearStr, 10);

        if (monthVal) {
            const mNum = parseInt(monthVal, 10);
            const year = (mNum >= 9 && mNum <= 12) ? startYear : endYear;
            const mStr = monthVal.padStart(2, '0');
            const lastDay = new Date(year, mNum, 0).getDate();

            startDate = `${year}-${mStr}-01`;
            endDate = `${year}-${mStr}-${lastDay}`;
        } else {
            startDate = `${startYear}-09-01`;
            endDate = `${endYear}-04-30`;
        }

        // Propíšeme vypočítané rozmezí do datumových inputů (selecty necháme svítit)
        if (startInput) startInput.value = startDate;
        if (endInput) endInput.value = endDate;
    }
    // 2. PRIORITA: Ručně zadané datum Od – Do
    else if (startVal || endVal) {
        startDate = startVal;
        endDate = endVal;
    }

    const params = [];
    if (startDate) params.push(`startDate=${startDate}`);
    if (endDate) params.push(`endDate=${endDate}`);

    return params.length > 0 ? `?${params.join('&')}` : '';
}

// 1. První graf (bloky)
function loadBlocksChart() {
    const queryParams = getChartDateRangeParams();

    return fetch(`/api/admin-blocks-stats${queryParams}`)
        .then(response => response.json())
        .then(res => {
            if (!res.success) return;

            // Nastavení výchozích hodnot do inputů, pokud jsou prázdné
            const startInput = DOM.chartStartDate;
            const endInput = DOM.chartEndDate;

            if (startInput && !startInput.value) startInput.value = res.defaultStart;
            if (endInput && !endInput.value) endInput.value = res.defaultEnd; // Tady se teď správně doplní limitDate!

            const totalBlocks = res.allCount;
            const freeBlocks = res.freeCount;
            const occupiedBlocks = res.bookedCount;

            const freePercent = totalBlocks > 0 ? ((freeBlocks / totalBlocks) * 100).toFixed(1) : 0;
            const occupiedPercent = totalBlocks > 0 ? ((occupiedBlocks / totalBlocks) * 100).toFixed(1) : 0;

            const ctx = document.getElementById('blocksDoughnutChart').getContext('2d');

            if (window.blocksChartInstance) {
                window.blocksChartInstance.destroy();
            }

            window.blocksChartInstance = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: [
                        `Volné ${freeBlocks}/${totalBlocks} ${freePercent} %`, 
                        `Obsazené ${occupiedBlocks}/${totalBlocks} ${occupiedPercent} %`
                    ],
                    datasets: [{
                        data: [freeBlocks, occupiedBlocks],
                        backgroundColor: [greenColor, redColor],
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: '#ffffff', font: { size: 13 }, boxWidth: 12, boxHeight: 12 }
                        },
                        tooltip: {
                            callbacks: {
                                title: function() { return ''; },
                                label: function(context) {
                                    return ` ${context.label.split('(')[0].trim()}`;
                                }
                            }
                        }
                    }
                },
                plugins: [{
                    id: 'centerText',
                    beforeDraw: function(chart) {
                        const width = chart.width;
                        const height = chart.height;
                        const ctx = chart.ctx;
                        ctx.restore();

                        const fontSize = (height / 114).toFixed(2);
                        ctx.font = `bold ${fontSize}em sans-serif`;
                        ctx.textBaseline = 'middle';
                        ctx.fillStyle = '#ffffff';

                        const text = `${totalBlocks}`;
                        const textX = Math.round((width - ctx.measureText(text).width) / 2);
                        const textY = height / 2 - 15;
                        ctx.fillText(text, textX, textY);
                        ctx.save();
                    }
                }]
            });

            if (res.limitDate) {
                savedLimitDate = String(res.limitDate).split('T')[0];

                if (DOM.limitDateInput) {
                    DOM.limitDateInput.value = savedLimitDate;
                }

                if (DOM.dashboardLimitDate) {
                    const [year, month, day] = savedLimitDate.split('-');
                    DOM.dashboardLimitDate.textContent = `${day}.${month}.${year}`;
                }
            }
        })
        .catch(err => console.error("Chyba při načítání prvního grafu:", err));
}

// 2. Druhý graf (typy událostí)
function loadEventTypesChart() {
    const queryParams = getChartDateRangeParams();

    fetch(`/api/admin-event-types-stats${queryParams}`)
        .then(response => response.json())
        .then(res => {
            if (!res.success || !res.stats) return;

            // Pojistka pro vyplnění inputů i z tohoto grafu, pokud by první doběhl později
            const startInput = DOM.chartStartDate;
            const endInput = DOM.chartEndDate;
            
            if (startInput && !startInput.value && res.defaultStart) startInput.value = res.defaultStart;
            if (endInput && !endInput.value && res.defaultEnd) endInput.value = res.defaultEnd;

            const statsMap = {};
            res.stats.forEach(item => {
                statsMap[item.type] = item.count;
            });

            const rentCount = statsMap['rent'] || 0;
            const schoolCount = statsMap['school'] || 0;
            const publicCount = statsMap['public'] || 0;

            const ctx = document.getElementById('eventTypesChart').getContext('2d');
            
            if (window.eventTypesChartInstance) {
                window.eventTypesChartInstance.destroy();
            }

            window.eventTypesChartInstance = new Chart(ctx, {
                type: 'pie',
                data: {
                    labels: ['Pronájmy', 'Školní akce', 'Veřejné bruslení'],
                    datasets: [{
                        data: [rentCount, schoolCount, publicCount],
                        backgroundColor: [greenColor, blueColor, yellowColor],
                        borderWidth: 0
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'bottom',
                            labels: { color: '#ffffff', font: { size: 12 }, boxHeight: 12, boxWidth: 12 }
                        }
                    }
                }
            });
        })
        .catch(err => console.error("Chyba při načítání statistik typů událostí:", err));
}

// 3. Třetí graf (Top 5 zákazníků)
function loadTopCustomersChart() {
    const queryParams = getChartDateRangeParams();

    fetch(`/api/admin-top-customers${queryParams}`)
        .then(response => response.json())
        .then(res => {

            if (!res.success || !res.customers) {
                console.warn("Server nevrátil data pro top zákazníky.");
                return;
            }

            const canvas = document.getElementById('topCustomersChart');
            if (!canvas) {
                console.error("Element #topCustomersChart nebyl v HTML nalezen!");
                return;
            }

            // Extrahujeme jména a počty pro graf
            const labels = res.customers.map(c => c.customer_name);
            const data = res.customers.map(c => c.order_count);

            const ctx = canvas.getContext('2d');
            
            if (window.topCustomersChartInstance) {
                window.topCustomersChartInstance.destroy();
            }

            window.topCustomersChartInstance = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: labels,
                    datasets: [{
                        label: 'Počet rezervací',
                        data: data,
                        backgroundColor: [
                            yellowColor,
                            greenColor,
                            blueColor,
                            redColor,
                            '#f59e0b'
                        ],
                        borderWidth: 0,
                        borderRadius: 4
                    }]
                },
                options: {
                    indexAxis: 'y', // Horizontální sloupcový graf
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            display: false
                        }
                    },
                    scales: {
                        x: {
                            beginAtZero: true,
                            ticks: {
                                color: '#ffffff',
                                stepSize: 1
                            },
                            grid: {
                                color: 'rgba(255, 255, 255, 0.1)'
                            }
                        },
                        y: {
                            ticks: {
                                color: '#ffffff',
                                font: { size: 12 }
                            },
                            grid: {
                                display: false
                            }
                        }
                    }
                }
            });
        })
        .catch(err => console.error("Chyba při načítání top zákazníků pro graf:", err));
}

async function initDashboard() {
    await loadBlocksChart();
    loadEventTypesChart();
    loadTopCustomersChart();
}

/**
 * 
 * EVENTS
 **/

function getEffectiveAdminEndDate() {
    if (latestEventLimitDate && savedLimitDate) {
        return latestEventLimitDate > savedLimitDate ? latestEventLimitDate : savedLimitDate;
    }
    return latestEventLimitDate || savedLimitDate || null;
}

let calendarResizeObserverInitialized = false;
function setupCalendarResizeObserver() {
    if (calendarResizeObserverInitialized) return;

    const resizeTarget = DOM.adminContent || document.getElementById("calendar")?.parentElement;
    if (!resizeTarget || typeof ResizeObserver === "undefined") return;

    let resizeRaf = null;
    const observer = new ResizeObserver(() => {
        if (!calendar || !DOM.eventsContent?.classList.contains("active")) return;
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(() => {
            calendar.updateSize();
        });
    });

    observer.observe(resizeTarget);
    calendarResizeObserverInitialized = true;
}

// vykreslení kalendáře
function initCalendar() {
    if (calendarInitialized) {
        if (calendar) {
            setTimeout(() => {
                calendar.render();
                setupCalendarResizeObserver();
                calendar.updateSize();
            }, 50);
        }
        return;
    }

    const calendarEl = document.getElementById('calendar');
    if (!calendarEl) return;

    calendar = new FullCalendar.Calendar(calendarEl, {
        locale: 'cs',
        initialView: 'timeGridWeek',
        height: '100%',
        nowIndicator: true,

        validRange: {
            end: getEffectiveAdminEndDate() ? addOneDay(getEffectiveAdminEndDate()) : undefined
        },

        dayHeaderDidMount: function(info) {
            if (info.view.type === "dayGridMonth") return;
            info.el.style.cursor = "pointer";
            info.el.addEventListener("click", () => {
                calendar.changeView('timeGridDay', info.date);
            });
        },

        dayMaxEvents: 3,

        customButtons: {
            printButton: {
            text: "",
            click: function() {
                window.print();
            }
            }
        },

        headerToolbar: {
            left: 'prev,next today printButton',
            center: 'title',
            right: 'timeGridDay,timeGridWeek,dayGridMonth'
        },

        buttonText: {
            today: "Dnes",
            week: "Týden",
            day: "Den",
            month: "Měsíc"
        },
        
        expandRows: false,
        firstDay: 1,

        slotMinTime: '06:00:00',
        slotMaxTime: '23:00:00',

        slotDuration: '01:00:00',
        slotLabelInterval: '01:00',

        allDaySlot: false,
        moreLinkText: 'další',

        events: "/api/events?includeUnpublished=1",

        eventClick: function(info) {
            currentEditingId = info.event.id;
            
            const props = info.event.extendedProps;
            currentEventIsBooked = (props.booked === true || props.booked === 1);

            const eventType = props.type;

            DOM.eventTitle.value = eventType;

            const clientNameInput = DOM.adminBookedClientName;
            const clientSurnameInput = DOM.adminBookedClientSurname;
            const clientTelInput = DOM.adminBookedClientTel;
            const clientEmailInput = DOM.adminBookedClientEmail;

            if (eventType === "school" && currentEventIsBooked) {
                DOM.eventTitle.value = "school_booked";
                DOM.schoolInfo.forEach(el => el.classList.add("active"));
                DOM.clientInfo.forEach(el => el.classList.add("active"));
                DOM.adminSchoolName.value = props.school_name || "";
                clientNameInput.value = props.client_name || "";
                clientSurnameInput.value = props.client_surname || "";
                clientTelInput.value = props.client_phone || "";
                clientEmailInput.value = props.client_email || "";
            } else if (currentEventIsBooked) {
                DOM.eventTitle.value = "booked";
                DOM.schoolInfo.forEach(el => el.classList.remove("active"));
                DOM.clientInfo.forEach(el => el.classList.add("active"));
                DOM.adminSchoolName.value = "";
                clientNameInput.value = props.client_name || "";
                clientSurnameInput.value = props.client_surname || "";
                clientTelInput.value = props.client_phone || "";
                clientEmailInput.value = props.client_email || "";

                if (DOM.repeatGroup) DOM.repeatGroup.style.display = "none";
                if (DOM.repeatUntilGroup) DOM.repeatUntilGroup.style.display = "none";
                if (DOM.eventRepeatUntil) DOM.eventRepeatUntil.required = false;
            } else {
                DOM.eventTitle.value = eventType;
                DOM.schoolInfo.forEach(el => el.classList.remove("active"));
                DOM.clientInfo.forEach(el => el.classList.remove("active"));
                DOM.adminSchoolName.value = "";
                clientNameInput.value = "";
                clientSurnameInput.value = "";
                clientTelInput.value = "";
                clientEmailInput.value = "";
            }

            DOM.eventStart.value = info.event.startStr.slice(0, 16);
            DOM.eventEnd.value = info.event.endStr ? info.event.endStr.slice(0, 16) : "";

            DOM.submitBtn.title = "Potvrdit změny";
            
            if (currentEventIsBooked) {
                DOM.deleteBtn.title = "Zrušit rezervaci";
            } else {
                DOM.deleteBtn.title = "Odstranit událost";
            }

            DOM.deleteBtn.style.display = "inline-block";
            DOM.cancelBtn.style.display = "inline-block";
        },

        eventClassNames: function(arg) {
            const type = arg.event.extendedProps.type;
            const booked = arg.event.extendedProps.booked;

            if(type === 'rent') {
                if(!booked) return ['event-rent'];
                else return ['event-rent-booked'];
            } else if (type === 'public') return ['event-public'];
            else if (type === 'booked') return ['event-booked'];
            else if (type === 'maintenance') return ['event-maintenance'];
            else if (type === 'school') {
                if(!booked) return ['event-school'];
                else return ['event-school-booked'];
            } 
            return [];
        },

        dayCellDidMount: function(info) {
            if (info.view.type === "dayGridMonth") {
                info.el.style.cursor = "pointer";
            }
        },

        dateClick: function(info) {
            if (info.view.type === "dayGridMonth") {
                calendar.changeView('timeGridDay', info.date);
            }
        },

        dayHeaderContent: function(arg) {
            const date = arg.date;
            const day = date.toLocaleDateString('cs-CZ', { weekday: 'short' });
            const fullDate = date.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
            const dayDate = date.toLocaleDateString('cs-CZ', { day: 'numeric' });

            if (arg.view.type === "dayGridMonth") {
                return { html: `<span class="day-name">${day}</span>` };
            }

            if (arg.view.type === "timeGridWeek" && window.innerWidth <= 430) {
                return {
                    html: `
                        <div class="day-header">
                            <span class="day-name">${day}</span>
                            <span class="day-date">${dayDate}</span>
                        </div>
                    `
                };
            }

            return {
                html: `
                    <div class="day-header">
                        <span class="day-name">${day}</span>
                        <span class="day-date">${fullDate}</span>
                    </div>
                `
            };
        }
    });
    calendar.render();
    setupCalendarResizeObserver();
    calendarInitialized = true;
}

// zobrazení inputů pro vyplnění údajů, po kliku na rezervovaný termín
DOM.eventTitle.addEventListener("change", function(e) {
    if(this.value === "booked") {
        DOM.clientInfo.forEach(element => {
            element.classList.add("active");
        })
        DOM.schoolInfo.forEach(element => {
            element.classList.remove("active");
        })
    } else if(this.value === "school_booked") {
        DOM.schoolInfo.forEach(element => {
            element.classList.add("active");
        })
        DOM.clientInfo.forEach(element => {
            element.classList.remove("active");
        })
    } else {
        DOM.clientInfo.forEach(element => {
            element.classList.remove("active");
        })
        DOM.schoolInfo.forEach(element => {
            element.classList.remove("active");
        })
    }
})

// opakovací tlačítko
if (DOM.eventRepeat) {
    DOM.eventRepeat.addEventListener("change", function () {
        const isRepeating = this.value !== "none";

        if (DOM.repeatUntilGroup) {
            DOM.repeatUntilGroup.style.display = isRepeating ? "flex" : "none";
        }

        if (DOM.eventRepeatUntil) {
            DOM.eventRepeatUntil.required = isRepeating;

            if (isRepeating && !DOM.eventRepeatUntil.value) {
                const defaultUntil = savedLimitDate || (DOM.limitDateInput ? DOM.limitDateInput.value : "");
                if (defaultUntil) {
                    DOM.eventRepeatUntil.value = defaultUntil;
                }
            } else if (!isRepeating) {
                DOM.eventRepeatUntil.value = "";
            }
        }
    });
}

// nastavení rozsahu zobrazení rozpisu - kalendáře
DOM.limitDateInput.addEventListener("change", function() {
    const selectedDate = this.value;
    //const today = new Date().toISOString().split('T')[0];
    const nextDay = addOneDay(selectedDate);

    // 1. Odešleme data na backend do tabulky setting
    fetch('/api/setting', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ limitDate: selectedDate })
    })
    .then(response => response.json())
    .then(res => {
        if (res.success) {
            calendar.setOption('validRange', {
                end: nextDay
            });
            setScheduleButtonsState(true);
        }
    })
    .catch(error => console.error('Chyba při ukládání:', error));
});

DOM.cancelBtn.addEventListener("click", function() {
    resetFormMode();
});

DOM.adminEventsForm.addEventListener("submit", function(e) {
    e.preventDefault();

    const isEditing = Boolean(currentEditingId);

    const selectedType = DOM.eventTitle.value;
    const clientNameVal = DOM.adminBookedClientName.value;
    const clientSurnameVal = DOM.adminBookedClientSurname.value;
    const clientTelVal = DOM.adminBookedClientTel.value;
    const clientEmailVal = DOM.adminBookedClientEmail.value;
    const schoolNameVal = DOM.adminSchoolName.value;
    
    let eventType = selectedType;
    let eventTitleText = "";

    if (selectedType === "public") eventTitleText = "Veřejné bruslení";
    else if (selectedType === "school") eventTitleText = "Pronájem pro školy";
    else if (selectedType === "school_booked") {
        eventTitleText = "Pronájem pro školy";
        eventType = "school";
    } else if (selectedType === "rent") eventTitleText = "Možnost pronájmu";
    else if (selectedType === "maintenance") eventTitleText = "Údržba ledu";
    else if (selectedType === "booked") {
        eventTitleText = "Možnost pronájmu";
        eventType = "rent";
    }

    let finalTitle = eventTitleText;

    const startVal = DOM.eventStart.value;
    const endVal = DOM.eventEnd.value;

    if (!endVal || endVal <= startVal) {
        showFormMessage(DOM.adminEventsForm, "Neplatně zadané datumy!", false);
        return;
    }

    // TADY PŘIDÁVÁME KLIENTSKSÁ DATA DO FORMULAR DATA
    const repeatVal = !currentEditingId && DOM.eventRepeat ? DOM.eventRepeat.value : "none";
    const repeatUntilVal = repeatVal !== "none" && DOM.eventRepeatUntil ? DOM.eventRepeatUntil.value : null;

    const formData = {
        title: finalTitle,
        start: startVal,
        end: endVal,
        type: eventType,
        school_name: schoolNameVal,
        name: clientNameVal,
        surname: clientSurnameVal,
        phone: clientTelVal,
        email: clientEmailVal,
        date: startVal,
        repeat: repeatVal,
        repeatUntil: repeatUntilVal
    };

    const url = currentEditingId 
        ? `/api/events/${currentEditingId}` 
        : '/api/events';
    
    const method = currentEditingId ? 'PUT' : 'POST';

    fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
    })
    .then(response => response.json())
    .then(res => {
        if(res.success) {
            calendar.refetchEvents(); 
            resetFormMode();
            refreshLimitPreviewFromCalendar();
            setScheduleButtonsState(true);

            const successText = isEditing 
                ? "Změny byly úspěšně uloženy" 
                : "Nová událost byla úspěšně vytvořena";

            showFormMessage(DOM.adminEventsForm, successText, true)
        } else {
            showFormMessage(DOM.adminEventsForm, "Akce se nezdařila.", false)
        }
    })
    .catch(error => console.error('Chyba:', error));
    showFormMessage(DOM.adminEventsForm, "Chyba připojení k serveru", false);
});

// tlačítko pro smazání rezervace ve formuláři
DOM.deleteBtn.addEventListener("click", function() {
    if (!currentEditingId) return;

    // Zjistíme aktuální stav přímo z kalendáře
    const event = calendar.getEventById(currentEditingId);
    const isBooked = event.extendedProps.booked;

    if (isBooked) {
        // SCÉNÁŘ A: Jde o rezervaci -> mažeme POUZE rezervaci v tabulce reservations, event v events zůstane!
        if (confirm("Opravdu chceš zrušit tuto rezervaci? Blok v kalendáři zůstane a vrátí se jako volný pronájem.")) {
            fetch(`/api/reservations/by-event/${currentEditingId}`, {
                method: 'DELETE'
            })
            .then(response => response.json())
            .then(res => {
                if (res.success) {
                    calendar.refetchEvents();
                    resetFormMode();
                    setScheduleButtonsState(true);
                    setTimeout(() => {
                        refreshLimitPreviewFromCalendar();
                    }, 150);
                } else {
                    alert("Nepodařilo se zrušit rezervaci.");
                }
            })
            .catch(error => console.error('Chyba při rušení rezervace:', error));
        }
    } else {
        // SCÉNÁŘ B: Jde o obyčejný volný event -> mažeme celou událost z tabulky events!
        if (confirm("Opravdu chceš tuto událost smazat?")) {
            fetch(`/api/events/${currentEditingId}`, {
                method: 'DELETE'
            })
            .then(response => response.json())
            .then(res => {
                if (res.success) {
                    calendar.refetchEvents();
                    resetFormMode();
                    setScheduleButtonsState(true);
                    setTimeout(() => {
                        refreshLimitPreviewFromCalendar();
                    }, 150);
                }
            })
            .catch(error => console.error('Chyba při mazání události:', error));
        }
    }
});

/*
* ADMIN
*/
DOM.passwordEyeIcon.forEach(icon => {
    icon.addEventListener('click', () => {
        
        const targetId = icon.getAttribute('data-target');
        const passwordInput = document.getElementById(targetId);

        if (passwordInput) {
            
            const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
            passwordInput.setAttribute('type', type);

            icon.classList.toggle('fa-eye');
            icon.classList.toggle('fa-eye-slash');
        }
    });
});

DOM.changePasswordForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;

    try {
        const response = await fetch('/api/change-password', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ currentPassword, newPassword })
        });

        const data = await response.json();

        if (data.success) {
            DOM.changePasswordForm.reset();
            showFormMessage(DOM.changePasswordFormSubmitContainer, "Heslo bylo úspěšně změněno", true);
        } else {
            console.log(data.error);
            showFormMessage(DOM.changePasswordFormSubmitContainer, "Heslo se nepodařilo změnit", false);
        }
    } catch (err) {
        console.error('Chyba při komunikaci se serverem:', err);
        showFormMessage(DOM.changePasswordFormSubmitContainer, "Chyba na straně serveru", false);
    }
});

/**
 * OBECNÉ
 */
// pole, které propojuje ikonu, textový odkaz a obsah v celém admin panelu
const navItems = [
    { icon: DOM.dashboardIcon, content: DOM.dashboardContent },
    { icon: DOM.eventsIcon, content: DOM.eventsContent },
    { icon: DOM.reservationsIcon, content: DOM.reservationsContent },
    { icon: DOM.inboxIcon, content: DOM.inboxContent },
    { icon: DOM.customersIcon, content: DOM.customersContent },
    { icon: DOM.adminUserIcon, content: DOM.adminUserContent},
    { icon: DOM.editIcon, content: DOM.editContent}
];

// Pomocná funkce pro přepnutí sekce a uložení do URL
function showSection(item) {
    DOM.allContents.forEach(content => content.classList.remove("active"));

    navItems.forEach(nav => {
        if(nav.icon) {
            nav.icon.classList.remove("active");
        }
        
        const textLink = nav.icon ? nav.icon.nextElementSibling : null;
        if(textLink) {
            textLink.classList.remove("active");
        }
        
    });

    item.content.classList.add("active");
    item.icon.classList.add("active");

    const activeTextLink = item.icon ? item.icon.nextElementSibling : null;
    activeTextLink.classList.add("active");

    if (item.content.id) {
        history.replaceState(null, null, '#' + item.content.id);
    }

    setTimeout(() => {
        if (DOM.adminContent) {
            DOM.adminContent.scrollTop = 0;
        }
        window.scrollTo(0, 0);
    }, 50);

    if (item.content === DOM.dashboardContent) {
        initDashboard();
    }

    if (item.content === DOM.eventsContent) {
        setTimeout(() => {
            initCalendar();
        }, 50);
    }

    if (item.content === DOM.reservationsContent) {
        loadAdminReservations();
    }

    if (item.content === DOM.customersContent) {
        loadCustomers();
    }

    if(item.content == DOM.inboxContent) {
        loadMessages();
    }

    if(item.content === DOM.editContent) {
        loadAdminContent();
    }
}

navItems.forEach(item => {
    if (item.icon && item.content) {
        const menuRow = item.icon.closest("li");
        if (menuRow) {
            menuRow.addEventListener("click", (e) => {
                e.preventDefault();
                showSection(item);
            });
        }
    }
});

/**
 * 
 * RESERVATIONS
 */
function loadAdminReservations() {
    if (!DOM.listContainer) return;

    fetch('/api/admin-reservations')
        .then(response => response.json())
        .then(res => {
            if (!res.success || !res.events) return;

            const events = res.events;
            DOM.listContainer.innerHTML = ""; // Vyčistíme starý obsah

            // 1. Získání dnešního a zítřejšího data v lokálním čase bez UTC chyb
            const now = new Date();
            const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            
            const tomorrow = new Date();
            tomorrow.setDate(tomorrow.getDate() + 1);
            const tomorrowStr = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;

            // 2. Seskupení událostí podle data
            const groupedByDate = {};
            events.forEach(ev => {
                // Bezpečné uříznutí prvních 10 znaků (vezme "YYYY-MM-DD" bez ohledu na mezeru nebo 'T')
                const dateKey = ev.start.substring(0, 10); 
                
                if (!groupedByDate[dateKey]) {
                    groupedByDate[dateKey] = [];
                }
                groupedByDate[dateKey].push(ev);
            });

            // 2. Procházení jednotlivých dnů a generování HTML
            for (const [dateStr, dayEvents] of Object.entries(groupedByDate)) {
                const totalCount = dayEvents.length;
                const bookedCount = dayEvents.filter(ev => ev.reservation_id).length;

                // Formátování data pro zobrazení
                const dateObj = new Date(dateStr);
                const dayOfWeek = dateObj.toLocaleDateString('cs-CZ', { weekday: 'long' });
                const formattedDate = dateObj.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });

                // Vytvoření kontejneru pro daný den
                const dayWrapper = document.createElement("div");
                dayWrapper.className = "reservation-day-group";
                
                let dayLabel = "";
                if (dateStr === todayStr) {
                    dayLabel = `Dnes, ${formattedDate}, ${dayOfWeek}`;
                    dayWrapper.classList.add("today");
                } else if (dateStr === tomorrowStr) {
                    dayLabel = `Zítra, ${formattedDate}, ${dayOfWeek}`;
                    dayWrapper.classList.add("tomorrow");
                } else {
                    dayLabel = `${formattedDate}, ${dayOfWeek}`;
                    dayWrapper.classList.remove("today", "tomorrow");
                }

                // Hlavička dne (např. "Dnes, 10.10.2026, sobota (2/4)")
                dayWrapper.innerHTML = `
                    <div class="reservation-day-header title">
                        <h3>${dayLabel}</h3>
                        <span class="day-stats text">${bookedCount}/${totalCount}</span>
                        <hr>
                    </div>
                    <div class="reservation-cards-container text"></div>
                `;

                const cardsContainer = dayWrapper.querySelector(".reservation-cards-container");

                // 3. Vykreslení jednotlivých karet (bloků) v daném dni
                dayEvents.forEach(ev => {
                    const startTime = ev.start.substring(11, 16);
                    const endTime = ev.end ? ev.end.substring(11, 16) : "";
                    const timeRange = `${startTime} - ${endTime}`;

                    const card = document.createElement("div");

                    if (ev.reservation_id) {
                        // Větší políčko pro rezervovaný termín se všemi informacemi
                        card.className = "reservation-card booked";
                        card.innerHTML = `
                            <div class="card-time">${timeRange}</div>
                            <div class="card-client-info">
                                <span>${ev.name} ${ev.surname}</span>
                                <span><i class="fa-solid fa-phone"></i> ${ev.phone}</span>
                                <span><i class="fa-solid fa-envelope"></i> ${ev.email}</span>
                                <span><i class="fa-solid fa-sticky-note"></i> ${ev.note || "- - - - -"}</span>
                            </div>
                        `;
                    } else {
                        // Menší, kompaktní políčko pro volný pronájem
                        card.className = "reservation-card free";
                        card.innerHTML = `
                            <div class="card-time">${timeRange}</div>
                            <div class="card-free-text">Možnost pronájmu (Volné)</div>
                        `;
                    }
                    cardsContainer.appendChild(card);
                });
                DOM.listContainer.appendChild(dayWrapper);
            }
        })
        .catch(err => console.error("Chyba při načítání rezervací:", err));
}

/*
* CUSTOMERS
*/
function loadCustomers() {
    const tbody = document.getElementById('customersTableBody');
    if (!tbody) return;

    fetch('/api/admin-customers')
        .then(response => response.json())
        .then(res => {
            if (!res.success || !res.customers) return;

            tbody.innerHTML = '';

            if (res.customers.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6">Zatím žádní zákazníci.</td></tr>';
                return;
            }

            res.customers.forEach(c => {
                const tr = document.createElement('tr');

                // Formátování data posledního pronájmu (opraveno na správný klíč z backendu)
                let formattedLastDate = 'Neuvedeno';
                if (c.last_completed_date) {
                    const dateObj = new Date(c.last_completed_date);
                    formattedLastDate = dateObj.toLocaleDateString('cs-CZ', { 
                        day: 'numeric', 
                        month: 'numeric', 
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                    });
                }

                tr.innerHTML = `
                    <td>${c.total_orders || c.order_count}</td>
                    <td>${c.name || ''}</td>
                    <td>${c.surname || ''}</td>
                    <td>${c.email || 'Neuvedeno'}</td>
                    <td>${c.phone || 'Neuvedeno'}</td>
                    <td>${formattedLastDate}</td>
                `;

                tbody.appendChild(tr);
            });
        })
        .catch(err => console.error("Chyba při načítání zákazníků:", err));
}

/**
 * EDIT
 */
// Seznam všech našich klíčů z HTML formuláře
const contentKeys = [
    'hp-public-skate',
    'hp-rent-ice',
    'hp-school',
    'hp-sharping',
    'hp-rental-skate',
    'hp-food',
    'hp-changing-room',

    'price-public-skate',
    'price-rent-ice',
    'price-school',
    'price-sharping',
    'price-rental-skate',
    'price-food',

    'schedule-working-days',
    'schedule-weekends',
    'schedule-sharping',
    'schedule-food',
    'schedule-rental-skate'
];

// načtení dat do formuláře, kde se mění obsah textů na webu
let originalContentValues = {};

async function loadAdminContent() {
    try {
        const res = await fetch('/api/content');
        const data = await res.json();
        
        if (data.success && data.content) {
            
            contentKeys.forEach(key => {
                const textarea = document.getElementById(key);
                if (textarea && data.content[key] !== undefined) {
                    textarea.value = data.content[key];
                    originalContentValues[key] = data.content[key];
                }
            });
        }
    } catch (err) {
        console.error('Chyba při načítání obsahu pro admin:', err);
    }
}

// uložení všech změn po odeslání formuláře
DOM.editContentForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    let hasChanges = false;
    for (const key of contentKeys) {
        const textarea = document.getElementById(key);
        if (textarea && textarea.value !== originalContentValues[key]) {
            hasChanges = true;
            break;
        }
    }

    if (!hasChanges) {
        showFormMessage(DOM.editContent, "Nebyla provedena žádná změna", false);
        return;
    }

    try {
        let allSuccess = true;
        
        for (const key of contentKeys) {
            const textValue = document.getElementById(key).value;

            const response = await fetch('/api/content/update', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    section_key: key, 
                    content: textValue 
                })
            });

            const data = await response.json();
            if(!data.success) {
                allSuccess = false;
                break;
            }
        }

        if (allSuccess) {
            showFormMessage(DOM.editContent, "Změny byly úspěšně uloženy", true);
        } else {
            showFormMessage(DOM.editContent, "Některé změny se nepodařilo uložit", false);
        }

    } catch (err) {
        console.error('Chyba při ukládání:', err);
        showFormMessage(DOM.editContent, "Chyba připojení k serveru", false);
    }
});


let latestEventLimitDate = null; // Nejzažší datum zjištěné z událostí v admin kalendáři

function getFurthestEventDate(events) {
    if (!Array.isArray(events) || events.length === 0) return null;

    let maxDate = null;

    events.forEach(ev => {
        const raw = ev.end || ev.start;
        if (!raw) return;

        const dateOnly = String(raw).split('T')[0].split(' ')[0];
        if (!maxDate || dateOnly > maxDate) {
            maxDate = dateOnly;
        }
    });

    return maxDate;
}

function formatCzechDate(dateStr) {
    if (!dateStr) return '-';
    const [year, month, day] = dateStr.split('-');
    return `${day}.${month}.${year}`;
}

async function refreshLimitPreviewFromCalendar() {
    try {
        const response = await fetch('/api/events?includeUnpublished=1');
        const data = await response.json();

        const events = Array.isArray(data)
            ? data
            : (Array.isArray(data.events) ? data.events : []);

        latestEventLimitDate = getFurthestEventDate(events);

        // Aktualizuje jen validRange admin kalendáře, aby šlo dál pracovat s aktuálními událostmi
        const effectiveEnd = getEffectiveAdminEndDate();
        if (calendar && effectiveEnd) {
            calendar.setOption('validRange', {
                end: addOneDay(effectiveEnd)
            });
        }

        const statusRes = await fetch('/api/events/pending-status');
        const statusData = await statusRes.json();

        const hasLimitChange = Boolean(latestEventLimitDate && savedLimitDate && latestEventLimitDate !== savedLimitDate);
        const hasPending = Boolean(statusData.success && statusData.hasPendingChanges) || hasLimitChange;

        setScheduleButtonsState(hasPending);
    } catch (err) {
        console.error("Chyba při zjišťování nejzazšího data událostí:", err);
    }
}

function setScheduleButtonsState(hasPending) {
    const discardBtn = document.getElementById("discardBtn");

    if (DOM.publishBtn) {
        DOM.publishBtn.disabled = !hasPending;
        DOM.publishBtn.classList.toggle("is-synced", !hasPending);
    }
    if (discardBtn) {
        discardBtn.style.display = hasPending ? "block" : "none";
    }
}

document.addEventListener("change", (e) => {
    if (e.target && e.target.id === "limitDate") {
        const isChanged = Boolean(e.target.value && e.target.value !== savedLimitDate);
        setScheduleButtonsState(isChanged);
    }
});

document.addEventListener("click", async (e) => {
    // 1. Kliknutí konkrétně na UPDATE BUTTON (#publishBtn)
    const publishBtn = e.target.closest("#publishBtn");
    if (publishBtn) {
        if (publishBtn.disabled) return;

        const limitDateInput = document.getElementById("limitDate");
        const manualDate = limitDateInput && limitDateInput.value && limitDateInput.value !== savedLimitDate
            ? limitDateInput.value
            : null;
        const dateToSave = manualDate || latestEventLimitDate || savedLimitDate || (limitDateInput ? limitDateInput.value : null) || today;

        publishBtn.disabled = true;

        try {
            const response = await fetch('/api/events/publish-schedule', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ limitDate: dateToSave })
            });
            const res = await response.json();

            if (!response.ok || !res.success) {
                throw new Error(res.error || "Rozpis se nepodařilo aktualizovat.");
            }

            savedLimitDate = dateToSave;
            latestEventLimitDate = dateToSave;

            const dashboardLimitDate = document.getElementById("endEventsDate");
            if (dashboardLimitDate) {
                dashboardLimitDate.textContent = formatCzechDate(savedLimitDate);
            }
            if (limitDateInput) {
                limitDateInput.value = savedLimitDate;
            }

            if (calendar) {
                calendar.setOption('validRange', {
                    end: addOneDay(savedLimitDate)
                });
                calendar.refetchEvents();
            }

            setScheduleButtonsState(false);
            showFormMessage(DOM.adminEventsForm, "Rozpis byl aktualizován.", true);
        } catch (err) {
            console.error("Chyba při aktualizaci limitního data:", err);
            setScheduleButtonsState(true);
            showFormMessage(DOM.adminEventsForm, "Rozpis se nepodařilo aktualizovat.", false);
        }
        return;
    }

    // 2. Kliknutí konkrétně na ZRUŠIT ZMĚNY (#discardBtn)
    const discardBtn = e.target.closest("#discardBtn");
    if (discardBtn) {
        if (!confirm("Opravdu chcete zrušit všechny nepublikované změny?")) return;

        try {
            const response = await fetch('/api/events/discard-changes', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
            });
            const res = await response.json();

            if (!response.ok || !res.success) {
                throw new Error(res.error || "Změny se nepodařilo zrušit.");
            }

            latestEventLimitDate = savedLimitDate;

            const limitDateInput = document.getElementById("limitDate");
            if (limitDateInput && savedLimitDate) {
                limitDateInput.value = savedLimitDate;
            }

            if (typeof resetFormMode === "function") {
                resetFormMode();
            }

            if (calendar) {
                if (savedLimitDate) {
                    calendar.setOption('validRange', {
                        end: addOneDay(savedLimitDate)
                    });
                }
                calendar.refetchEvents();
            }

            setScheduleButtonsState(false);
            showFormMessage(DOM.adminEventsForm, "Nepublikované změny byly zrušeny.", true);
        } catch (err) {
            console.error("Chyba při rušení změn:", err);
            showFormMessage(DOM.adminEventsForm, "Změny se nepodařilo zrušit.", false);
        }
    }
});