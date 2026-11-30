
// ======================================
// CINEOS MOVIE DATA
// ======================================

const movies = [
    {
        id: 1,
        title: "Demon Slayer Infinity castle",
        genre: "Action/Animation",
        duration: "155 minutes",
        rating: "R-13",
        price: 350,
        poster: "../images/poster.jfif",
        description: "After losing his family and watching his younger sister become a demon, Tanjiro Kamado joins the Demon Slayer Corps to avenge them. The leader of the Twelve Kizuki captures Lady Tamayo after Ubuyashiki's attempt to stop him fails, plunging Tanjiro, Zenitsu, Inosuke, and the Hashira into the demons' stronghold, the Infinity Castle. Now, they must face off against some of their most powerful foes.",
        schedules: ["10:00 AM", "6:30 PM"]
    },
    {
        id: 2,
        title: "Spiderman Brand New day",
        genre: "Adventure/Sci-fi",
        duration: "145 minutes",
        rating: "PG-13",
        price: 260,
        poster: "../images/spiderman poster.jfif",
        description: "It's a brand-new day for Peter Parker. Fighting crime full-time as Spider-Man in a world that doesn't remember him-and the pressure of seeing his old friends move on without him-sparks a change in Peter he may not have the power to control. But that transformation might also be the only thing that can stop a shocking new threat to the city and those he loves -- a powerful villain no one can even see. The world may have forgotten Peter Parker, but he hasn't forgotten them.",
        schedules: ["10:30 AM", "12:30 PM", "7:00 PM"]
    },
    {
        id: 3,
        title: "Titanic",
        genre: "Romance/Adventure",
        duration: "195 minutes",
        rating: "PG-13",
        price: 300,
        poster: "../images/titanic poster.jfif",
        description: "Titanic during its ill-fated April 1912 maiden voyage before the ship hits an iceberg and sinks.",
        schedules: ["10:30 AM", "1:00 PM", "4:00 PM", "7:30 PM"]
    },
    {
        id: 4,
        title: "Harry potter",
        genre: "Fantasy/Mystery/Adventure",
        duration: "152 minutes",
        rating: "PG",
        price: 220,
        poster: "../images/Harry potter poster.jfif",
        description: "A young wizard named Harry Potter and his battle against the dark wizard Lord Voldemort. Raised by his cruel, non-magical aunt and uncle, Harry learns at age 11 that he is a wizard and famous in the magical world as the boy who lived after surviving Voldemort's attack that killed his parents.",
        schedules: ["9:00 AM", "3:00 PM"]
    },
    {
        id: 5,
        title: "Annabelle",
        genre: "Horror",
        duration: "99 minutes",
        rating: "Rated-16",
        price: 220,
        poster: "../images/Annabelle poster.jfif",
        description: "John Form gifts his pregnant wife Mia a vintage doll, which a satanic cult's violent home invasion turns into a vessel for a soul-hunting demon.",
        schedules: ["2:40 PM", "6:00 PM"]
    },
    {
        id: 6,
        title: "When life Gives you tangerines",
        genre: "Romance/Drama/Slice-of-life",
        duration: "85 minutes",
        rating: "PG",
        price: 220,
        poster: "../images/When life Gives you tangerines.jpg",
        description: "Ae-sun and Gwan-sik from their youth on Jeju Island in the 1950s through decades of family life, hardship, and changing times in South Korea.",
        schedules: ["11:00 AM", "3:00 PM"]
    }
];


// ======================================
// SHARED HELPERS
// ======================================

const getEl = id => document.getElementById(id);

function on(id, event, callback) {
    const element = getEl(id);
    if (element) element.addEventListener(event, callback);
}

function setText(id, value) {
    const element = getEl(id);
    if (element) element.textContent = value;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}


// ======================================
// CINEOS OS CORE CONNECTION
// ======================================

const osCore = window.CineOSCore;

async function simulateBookingProcess() {
    if (!osCore) {
        console.error("CineOSCore unavailable.");
        return false;
    }

    let pid = null;

    try {
        const process = osCore.systemCall("CREATE_PROCESS", "Ticket Booking", {
            priority: 0,
            cpuBurst: 2,
            ioBurst: 2
        });

        if (!process) throw new Error("Process creation failed.");

        pid = process.pid;
        console.log("Ticket Booking created:", pid);

        let running = osCore.getProcesses().find(p => p.state === "RUNNING");

        if (running) osCore.systemCall("YIELD", running.pid);

        osCore.systemCall("SCHEDULE_CPU");

        let current = osCore.getProcesses().find(p => p.pid === pid);

        if (!current || current.state !== "RUNNING") {
            throw new Error("Scheduler did not assign CPU to booking.");
        }

        osCore.systemCall("CPU_EXECUTE", pid, 1);
        await delay(700);

        osCore.systemCall("IO_REQUEST", pid, "Booking Database");
        await delay(1000);

        osCore.systemCall("IO_ADVANCE", pid, 2);

        running = osCore.getProcesses().find(p => p.state === "RUNNING");

        if (running && running.pid !== pid) {
            osCore.systemCall("YIELD", running.pid);
        }

        current = osCore.getProcesses().find(p => p.pid === pid);

        if (!current || current.state !== "RUNNING") {
            throw new Error("Booking process could not resume.");
        }

        osCore.systemCall("CPU_EXECUTE", pid, current.remainingTime);

        current = osCore.getProcesses().find(p => p.pid === pid);

        if (current && current.state !== "TERMINATED") {
            throw new Error("Booking process did not terminate.");
        }

        console.log("Ticket Booking process completed. PID:", pid);
        return true;

    } catch (error) {
        console.error("Booking process error:", error.message);

        if (pid !== null) {
            const current = osCore.getProcesses().find(p => p.pid === pid);

            if (current && current.state !== "TERMINATED") {
                osCore.systemCall("TERMINATE_PROCESS", pid);
            }
        }

        return false;
    }
}


// ======================================
// BOOKING STORAGE AND VARIABLES
// ======================================

let selectedMovie = null;
let selectedSchedule = null;
let selectedSeats = [];
let currentScreeningID = null;

const BOOKING_STORAGE_KEY = "cineosBookings";
const BOOKING_RECORDS_KEY = "cineosBookingRecords";

function loadStorage(key, fallback) {
    try {
        const saved = localStorage.getItem(key);
        return saved ? JSON.parse(saved) : fallback;
    } catch (error) {
        console.error(`Could not load ${key}:`, error);
        return fallback;
    }
}

let bookings = loadStorage(BOOKING_STORAGE_KEY, {});
let bookingRecords = loadStorage(BOOKING_RECORDS_KEY, []);

if (!bookings || typeof bookings !== "object" || Array.isArray(bookings)) {
    bookings = {};
}

if (!Array.isArray(bookingRecords)) {
    bookingRecords = [];
}

function saveBookings() {
    try {
        localStorage.setItem(BOOKING_STORAGE_KEY, JSON.stringify(bookings));
    } catch (error) {
        console.error("Could not save bookings:", error);
    }
}

function saveBookingRecords() {
    try {
        localStorage.setItem(BOOKING_RECORDS_KEY, JSON.stringify(bookingRecords));
    } catch (error) {
        console.error("Could not save booking records:", error);
    }
}

function createScreeningID(movieID, date, time) {
    const safeTime = time.replace(/[^a-zA-Z0-9]/g, "-");
    return `movie-${movieID}_${date}_${safeTime}`;
}

function getOccupiedSeats(screeningID) {
    return Array.isArray(bookings[screeningID]) ? bookings[screeningID] : [];
}

function getLocalDateString() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function updateAvailableSeatCount() {
    const count = getEl("seat-count");
    if (!count) return;

    count.textContent = currentScreeningID
        ? String(60 - getOccupiedSeats(currentScreeningID).length)
        : "60";
}


// ======================================
// ADMIN DASHBOARD AND REPORTS
// ======================================

function getCinemaStatistics() {
    const totalSchedules = movies.reduce(
        (total, movie) => total + movie.schedules.length, 0
    );

    const totalRevenue = bookingRecords.reduce(
        (total, booking) => total + Number(booking.total || 0), 0
    );

    const totalTickets = bookingRecords.reduce(
        (total, booking) => total + (
            Array.isArray(booking.seats) ? booking.seats.length : 0
        ), 0
    );

    const confirmedBookings = bookingRecords.filter(
        booking => booking.status === "Confirmed"
    ).length;

    return {
        totalBookings: bookingRecords.length,
        totalMovies: movies.length,
        totalSchedules,
        totalRevenue,
        totalTickets,
        confirmedBookings
    };
}

function updateAdminDashboard() {
    const stats = getCinemaStatistics();

    setText("admin-booking-count", String(stats.totalBookings).padStart(2, "0"));
    setText("admin-movie-count", String(stats.totalMovies).padStart(2, "0"));
    setText("admin-screening-count", String(stats.totalSchedules).padStart(2, "0"));
    setText("admin-revenue", `₱${stats.totalRevenue.toLocaleString("en-PH")}`);
}


function displayAdminBookings() {
    const list = getEl("admin-booking-list");
    if (!list) return;  

    if (!bookingRecords.length) {
        list.innerHTML = `
            <p>No booking records found yet.</p>
            <p>New customer reservations will appear here.</p>
        `;
        return;
    }

    list.innerHTML = [...bookingRecords].reverse().map(booking => {
        const seats = Array.isArray(booking.seats)
            ? booking.seats.join(", ")
            : "Not available";

        return `
            <div class="panel" style="margin-top: 15px;">
                <div class="info-row">
                    <span>Booking Reference</span>
                    <strong>${escapeHTML(booking.reference)}</strong>
                </div>

                <div class="info-row">
                    <span>Buyer's Name</span>
                    <strong>${escapeHTML(booking.buyerName || "Not provided")}</strong>
                </div>

                <div class="info-row">
                    <span>Movie</span>
                    <strong>${escapeHTML(booking.movie)}</strong>
                </div>

                <div class="info-row">
                    <span>Screening Date</span>
                    <strong>${escapeHTML(booking.date)}</strong>
                </div>

                <div class="info-row">
                    <span>Screening Time</span>
                    <strong>${escapeHTML(booking.time)}</strong>
                </div>

                <div class="info-row">
                    <span>Seats</span>
                    <strong>${escapeHTML(seats)}</strong>
                </div>

                <div class="info-row">
                    <span>Total Amount</span>
                    <strong>₱${Number(booking.total || 0).toLocaleString("en-PH")}</strong>
                </div>

                <div class="info-row">
                    <span>Status</span>
                    <strong class="online">${escapeHTML(booking.status || "Unknown")}</strong>
                </div>
            </div>
        `;
    }).join("");
}


function displayAdminScreenings() {
    const list = getEl("admin-screening-list");
    if (!list) return;

    list.innerHTML = movies.map(movie => `
        <div class="panel" style="margin-top: 15px;">
            <h3>${escapeHTML(movie.title)}</h3>
            <div class="info-row">
                <span>Genre</span>
                <strong>${escapeHTML(movie.genre)}</strong>
            </div>
            <div class="info-row">
                <span>Duration</span>
                <strong>${escapeHTML(movie.duration)}</strong>
            </div>
            <div class="info-row">
                <span>Ticket Price</span>
                <strong>₱${Number(movie.price).toLocaleString("en-PH")}</strong>
            </div>
            <div class="info-row">
                <span>Available Screening Times</span>
                <strong>${movie.schedules.map(escapeHTML).join(" | ") || "No schedules"}</strong>
            </div>
        </div>
    `).join("");
}

function displayCinemaReports() {
    const report = getEl("admin-report-content");
    if (!report) return;

    const stats = getCinemaStatistics();

    report.innerHTML = `
        <div class="stats-grid">
            <div class="stat-card">
                <p>Total Bookings</p>
                <h2>${stats.totalBookings}</h2>
                <small>Recorded reservations</small>
            </div>
            <div class="stat-card">
                <p>Confirmed Bookings</p>
                <h2>${stats.confirmedBookings}</h2>
                <small>Successful reservations</small>
            </div>
            <div class="stat-card">
                <p>Tickets Sold</p>
                <h2>${stats.totalTickets}</h2>
                <small>Total reserved seats</small>
            </div>
            <div class="stat-card">
                <p>Total Revenue</p>
                <h2>₱${stats.totalRevenue.toLocaleString("en-PH")}</h2>
                <small>Demo booking revenue</small>
            </div>
        </div>

        <div class="panel" style="margin-top: 20px;">
            <h3>Cinema Overview</h3>
            <div class="info-row">
                <span>Registered Movies</span>
                <strong>${stats.totalMovies}</strong>
            </div>
            <div class="info-row">
                <span>Available Screening Times</span>
                <strong>${stats.totalSchedules}</strong>
            </div>
            <div class="info-row">
                <span>Total Tickets Sold</span>
                <strong>${stats.totalTickets}</strong>
            </div>
            <div class="info-row">
                <span>Generated Revenue</span>
                <strong>₱${stats.totalRevenue.toLocaleString("en-PH")}</strong>
            </div>
        </div>
    `;
}


// ======================================
// ADMIN LOGIN SYSTEM
// ======================================

const ADMIN_STORAGE_KEY = "cineosAdminCredentials";
const ADMIN_SESSION_KEY = "cineosAdminSession";

function isAdminLoggedIn() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === "active";
}

function isAdminPage(pageName) {
    return [
        "admin-dashboard",
        "admin-bookings",
        "admin-screenings",
        "admin-reports"
    ].includes(pageName);
}

function updateAdminInterface() {
    const loggedIn = isAdminLoggedIn();

    if (getEl("admin-navigation")) {
        getEl("admin-navigation").hidden = !loggedIn;
    }

    if (getEl("admin-portal-button")) {
        getEl("admin-portal-button").hidden = loggedIn;
    }

    if (getEl("admin-logout-button")) {
        getEl("admin-logout-button").hidden = !loggedIn;
    }

    setText("mode-indicator", loggedIn ? "ADMIN MODE" : "USER MODE");
}

function openAdminAccess() {
    const hasCredentials = localStorage.getItem(ADMIN_STORAGE_KEY) !== null;

    if (getEl("admin-setup-form")) {
        getEl("admin-setup-form").hidden = hasCredentials;
    }

    if (getEl("admin-login-form")) {
        getEl("admin-login-form").hidden = !hasCredentials;
    }

    setText("admin-auth-title", hasCredentials
        ? "Administrator Login"
        : "Administrator Setup");

    setText("admin-auth-description", hasCredentials
        ? "Sign in to access CineOS management."
        : "Create your administrator account to access CineOS management.");

    openPage("admin-access");
}


// First-time setup

on("admin-setup-form", "submit", event => {
    event.preventDefault();

    const username = getEl("setup-username").value.trim();
    const password = getEl("setup-password").value;
    const confirmPassword = getEl("setup-confirm-password").value;
    const message = getEl("setup-message");

    if (username.length < 3) {
        message.textContent = "Username must contain at least 3 characters.";
        return;
    }

    if (password.length < 6) {
        message.textContent = "Password must contain at least 6 characters.";
        return;
    }

    if (password !== confirmPassword) {
        message.textContent = "Passwords do not match.";
        return;
    }

    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify({ username, password }));
    sessionStorage.setItem(ADMIN_SESSION_KEY, "active");

    message.textContent = "Admin account created successfully.";
    getEl("admin-setup-form").reset();

    updateAdminInterface();
    openPage("admin-dashboard");
});


// Admin login

on("admin-login-form", "submit", event => {
    event.preventDefault();

    const username = getEl("login-username").value.trim();
    const password = getEl("login-password").value;
    const message = getEl("login-message");
    const saved = localStorage.getItem(ADMIN_STORAGE_KEY);

    if (!saved) {
        message.textContent = "No admin account found. Please create one first.";
        return;
    }

    let credentials;

    try {
        credentials = JSON.parse(saved);
    } catch (error) {
        message.textContent = "Admin account data is invalid.";
        console.error("Admin credentials error:", error);
        return;
    }

    if (username === credentials.username && password === credentials.password) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "active");
        message.textContent = "Login successful.";
        getEl("admin-login-form").reset();

        updateAdminInterface();
        openPage("admin-dashboard");
    } else {
        message.textContent = "Incorrect username or password.";
    }
});

function adminLogout() {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    updateAdminInterface();
    openPage("dashboard");
    alert("Admin logged out successfully.");
}

on("admin-logout-button", "click", adminLogout);

on("admin-portal-button", "click", () => {
    if (isAdminLoggedIn()) {
        openPage("admin-dashboard");
    } else {
        openAdminAccess();
    }
});

on("admin-back-button", "click", () => openPage("dashboard"));


// ======================================
// PAGE NAVIGATION
// ======================================

const pages = document.querySelectorAll(".page");
const navButtons = document.querySelectorAll(".nav-link[data-page]");
const appButtons = document.querySelectorAll(".app-card[data-page]");

function openPage(pageName) {
    if (isAdminPage(pageName) && !isAdminLoggedIn()) {
        openAdminAccess();
        return;
    }

    pages.forEach(page => page.classList.remove("active"));

    const target = getEl(pageName);

    if (!target) {
        console.warn("Page not found:", pageName);
        return;
    }

    target.classList.add("active");

    const pageRenderers = {
        "admin-dashboard": updateAdminDashboard,
        "admin-bookings": displayAdminBookings,
        "admin-screenings": displayAdminScreenings,
        "admin-reports": displayCinemaReports
    };

    if (pageRenderers[pageName]) {
        pageRenderers[pageName]();
    }

    navButtons.forEach(button => {
        button.classList.toggle("active", button.dataset.page === pageName);
    });

    const title = pageName.split("-")
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(" ");

    setText("page-heading", title);
    setText("current-page", title);
}

navButtons.forEach(button => {
    button.addEventListener("click", () => openPage(button.dataset.page));
});

appButtons.forEach(button => {
    button.addEventListener("click", () => openPage(button.dataset.page));
});

document.querySelectorAll(".navigation a.nav-link, a.app-card").forEach(link => {
    link.addEventListener("click", event => {
        if (!isAdminLoggedIn()) {
            event.preventDefault();
            openAdminAccess();
        }
    });
});


// Back buttons

[
    ["back-to-dashboard", "dashboard"],
    ["back-booking-dashboard", "admin-dashboard"],
    ["back-screening-dashboard", "admin-dashboard"],
    ["back-reports-dashboard", "admin-dashboard"],
    ["back-to-movies", "cinema"],
    ["back-to-schedule", "schedule"],
    ["return-home", "dashboard"]
].forEach(([id, page]) => {
    on(id, "click", () => openPage(page));
});


// ======================================
// MOVIE CATALOG
// ======================================

function displayMovies() {
    const grid = getEl("movie-grid");
    if (!grid) return;

    grid.innerHTML = "";

    movies.forEach(movie => {
        const card = document.createElement("div");
        card.className = "movie-card";

        card.innerHTML = `
            <img src="${movie.poster}" alt="${escapeHTML(movie.title)}">
            <div class="movie-card-info">
                <h3>${escapeHTML(movie.title)}</h3>
                <p>${escapeHTML(movie.genre)}</p>
                <p>${escapeHTML(movie.duration)}</p>
                <p class="movie-price">Ticket: ₱${movie.price}</p>
            </div>
        `;

        card.addEventListener("click", () => showMovieDetails(movie.id));
        card.addEventListener("dblclick", () => showScreening(movie.id));

        grid.appendChild(card);
    });

    setText("movie-count", String(movies.length).padStart(2, "0"));
}

displayMovies();


// ======================================
// MOVIE DETAILS
// ======================================

const movieModal = getEl("movie-modal");

function showMovieDetails(movieID) {
    selectedMovie = movies.find(movie => movie.id === movieID);
    if (!selectedMovie) return;

    getEl("detail-poster").src = selectedMovie.poster;
    setText("detail-title", selectedMovie.title);
    setText("detail-meta",
        `${selectedMovie.genre} | ${selectedMovie.duration} | ${selectedMovie.rating} | ₱${selectedMovie.price}`
    );
    setText("detail-description", selectedMovie.description);

    if (movieModal) movieModal.classList.add("show");
}

on("close-modal", "click", () => {
    if (movieModal) movieModal.classList.remove("show");
});

if (movieModal) {
    movieModal.addEventListener("click", event => {
        if (event.target === movieModal) movieModal.classList.remove("show");
    });
}


// ======================================
// SCREENING SCHEDULE
// ======================================

function showScreening(movieID) {
    selectedMovie = movies.find(movie => movie.id === movieID);
    if (!selectedMovie) return;

    selectedSchedule = null;
    selectedSeats = [];
    currentScreeningID = null;

    setText("schedule-movie-title",
        `${selectedMovie.title} | Ticket: ₱${selectedMovie.price}`
    );

    if (getEl("choose-seats")) getEl("choose-seats").disabled = true;

    const dateInput = getEl("screening-date");

    if (dateInput) {
        dateInput.min = getLocalDateString();
        dateInput.value = getLocalDateString();
    }

    displaySchedules();

    if (movieModal) movieModal.classList.remove("show");

    openPage("schedule");
}

function displaySchedules() {
    const grid = getEl("schedule-grid");
    if (!grid || !selectedMovie) return;

    grid.innerHTML = "";

    selectedMovie.schedules.forEach(time => {
        const button = document.createElement("button");
        button.className = "schedule-option";
        button.textContent = time;

        button.addEventListener("click", () => {
            selectedSchedule = time;
            selectedSeats = [];
            currentScreeningID = null;

            document.querySelectorAll(".schedule-option").forEach(option => {
                option.classList.remove("selected");
            });

            button.classList.add("selected");

            if (getEl("choose-seats")) {
                getEl("choose-seats").disabled = false;
            }
        });

        grid.appendChild(button);
    });
}

on("screening-date", "change", () => {
    selectedSchedule = null;
    selectedSeats = [];
    currentScreeningID = null;

    document.querySelectorAll(".schedule-option").forEach(option => {
        option.classList.remove("selected");
    });

    if (getEl("choose-seats")) getEl("choose-seats").disabled = true;

    updateAvailableSeatCount();
});

on("schedule-button", "click", () => {
    if (selectedMovie) showScreening(selectedMovie.id);
});


// ======================================
// SEATING PLAN
// ======================================

const seatMap = getEl("seat-map");

function showSeatingPlan() {
    if (!selectedMovie || !selectedSchedule) return;

    const screeningDate = getEl("screening-date").value;

    if (!screeningDate) {
        alert("Please select a screening date.");
        return;
    }

    currentScreeningID = createScreeningID(
        selectedMovie.id,
        screeningDate,
        selectedSchedule
    );

    selectedSeats = [];

    setText("seat-movie-title",
        `${selectedMovie.title} | ₱${selectedMovie.price} per ticket`
    );
    setText("seat-screening-info", `${screeningDate} | ${selectedSchedule}`);

    createSeats();
    updateBookingSummary();
    updateAvailableSeatCount();
    openPage("seating");
}

function createSeats() {
    if (!seatMap) return;

    seatMap.innerHTML = "";

    const occupiedSeats = getOccupiedSeats(currentScreeningID);
    const rows = ["A", "B", "C", "D", "E", "F"];

    rows.forEach(row => {
        for (let number = 1; number <= 10; number++) {
            const seatID = row + number;
            const seat = document.createElement("button");

            seat.className = "seat";
            seat.textContent = seatID;

            if (occupiedSeats.includes(seatID)) {
                seat.classList.add("occupied");
                seat.disabled = true;
            } else {
                seat.addEventListener("click", () => toggleSeat(seatID, seat));
            }

            seatMap.appendChild(seat);
        }
    });
}

function toggleSeat(seatID, seatElement) {
    if (getOccupiedSeats(currentScreeningID).includes(seatID)) return;

    if (selectedSeats.includes(seatID)) {
        selectedSeats = selectedSeats.filter(seat => seat !== seatID);
        seatElement.classList.remove("selected");
    } else {
        selectedSeats.push(seatID);
        seatElement.classList.add("selected");
    }

    updateBookingSummary();
}

function updateBookingSummary() {
    const price = selectedMovie ? selectedMovie.price : 0;
    const total = selectedSeats.length * price;

    setText("selected-seats",
        selectedSeats.length ? selectedSeats.join(", ") : "None"
    );
    setText("total-price", `₱${total}`);

    if (getEl("confirm-booking")) {
        getEl("confirm-booking").disabled = selectedSeats.length === 0;
    }
}

on("choose-seats", "click", showSeatingPlan);



// ======================================
// BOOKING CONFIRMATION
// ======================================

on("confirm-booking", "click", async () => {
    if (
        !selectedSeats.length ||
        !selectedMovie ||
        !selectedSchedule ||
        !currentScreeningID
    ) return;

    const confirmedMovie = selectedMovie;
    const confirmedSchedule = selectedSchedule;
    const screeningID = currentScreeningID;

    // Get buyer's name
    const buyerName = getEl("buyer-name").value.trim();

    if (!buyerName) {
        alert("Please enter your full name before confirming your booking.");
        getEl("buyer-name").focus();
        return;
    }

    const bookingDate = getEl("screening-date").value;
    const confirmedSeats = [...selectedSeats];
    const total = confirmedSeats.length * confirmedMovie.price;

    const occupiedSeats = getOccupiedSeats(screeningID);
    const hasConflict = confirmedSeats.some(seat =>
        occupiedSeats.includes(seat)
    );

    if (hasConflict) {
        alert("One or more selected seats have already been booked. Please choose again.");
        selectedSeats = [];
        createSeats();
        updateBookingSummary();
        updateAvailableSeatCount();
        return;
    }

    const button = getEl("confirm-booking");
    const originalText = button.textContent;

    button.disabled = true;
    button.textContent = "Processing Booking...";

    const processCompleted = await simulateBookingProcess();

    if (!processCompleted) {
        console.warn("Booking will continue, but OS process simulation was unsuccessful.");
    }

    if (!bookings[screeningID]) bookings[screeningID] = [];

    bookings[screeningID].push(...confirmedSeats);
    saveBookings();

    const bookingReference = "CINE-" + Date.now().toString().slice(-8);

    // Create booking record
    const newBooking = {
        reference: bookingReference,
        buyerName: buyerName,
        movie: confirmedMovie.title,
        movieID: confirmedMovie.id,
        date: bookingDate,
        time: confirmedSchedule,
        seats: confirmedSeats,
        ticketPrice: confirmedMovie.price,
        total,
        status: "Confirmed"
    };

    bookingRecords.push(newBooking);
    saveBookingRecords();

    // Display booking confirmation
    const information = getEl("booking-information");

    if (information) {
        information.innerHTML = `
            <p><strong>Booking Reference:</strong> ${escapeHTML(bookingReference)}</p>
            <p><strong>Buyer's Name:</strong> ${escapeHTML(buyerName)}</p>
            <p><strong>Movie:</strong> ${escapeHTML(confirmedMovie.title)}</p>
            <p><strong>Date:</strong> ${escapeHTML(bookingDate)}</p>
            <p><strong>Time:</strong> ${escapeHTML(confirmedSchedule)}</p>
            <p><strong>Seats:</strong> ${escapeHTML(confirmedSeats.join(", "))}</p>
            <p><strong>Ticket Price:</strong> ₱${confirmedMovie.price}</p>
            <p><strong>Total:</strong> ₱${total}</p>
            <p><strong>Status:</strong> Confirmed (Demo)</p>
        `;
    }

    updateAdminDashboard();

    // Reset booking selections
    selectedSeats = [];
    createSeats();
    updateBookingSummary();
    updateAvailableSeatCount();

    getEl("buyer-name").value = "";

    button.disabled = false;
    button.textContent = originalText;

    openPage("confirmation");
});



// ======================================
// MY TICKETS
// ======================================

function showTicketMessage(message) {
    const result = getEl("ticket-result");
    if (!result) return;

    result.innerHTML = "";

    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    result.appendChild(paragraph);
}

function searchBookingTicket() {
    const input = getEl("ticket-reference");
    const result = getEl("ticket-result");

    if (!input || !result) {
        console.error("My Tickets elements are missing.");
        return;
    }

    const reference = input.value.trim().toUpperCase();
    result.innerHTML = "";

    if (!reference) {
        showTicketMessage("Please enter your Booking Reference.");
        return;
    }

    const booking = bookingRecords.find(item =>
        String(item.reference || "").toUpperCase() === reference
    );

    if (!booking) {
        showTicketMessage("No booking found. Please check your Booking Reference.");
        return;
    }

    const ticket = document.createElement("div");
    ticket.className = "digital-ticket";

    const heading = document.createElement("h2");
    heading.textContent = "CineOS Digital Ticket";
    ticket.appendChild(heading);

    
    const details = [
        ["Booking Reference", booking.reference],
        ["Buyer's Name", booking.buyerName || "Not provided"],
        ["Movie", booking.movie],
        ["Screening Date", booking.date],
        ["Screening Time", booking.time],
        ["Seats", Array.isArray(booking.seats) ? booking.seats.join(", ") : "Not available"],
        ["Ticket Price", `₱${Number(booking.ticketPrice || 0).toLocaleString("en-PH")}`],
        ["Total Amount", `₱${Number(booking.total || 0).toLocaleString("en-PH")}`],
        ["Booking Status", booking.status || "Unknown"]
    ];


    details.forEach(([label, value]) => {
        const row = document.createElement("p");
        const strong = document.createElement("strong");
        const span = document.createElement("span");

        strong.textContent = label + ": ";
        span.textContent = String(value);

        row.append(strong, span);
        ticket.appendChild(row);
    });

    result.appendChild(ticket);
}

on("search-ticket", "click", searchBookingTicket);

on("ticket-reference", "keydown", event => {
    if (event.key === "Enter") searchBookingTicket();
});


// ======================================
// LIVE CLOCK
// ======================================

function updateClock() {
    const now = new Date();

    setText("clock", now.toLocaleTimeString());

    setText("taskbar-clock", now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
    }));
}

updateClock();
setInterval(updateClock, 1000);


// ======================================
// SYSTEM INITIALIZATION
// ======================================

updateAdminInterface();
updateAdminDashboard();
updateAvailableSeatCount();

console.log("================================");
console.log("CineOS v1.2");
console.log("System successfully initialized.");
console.log("Cinema Manager: Ready");
console.log("Movie Catalog: Loaded");
console.log("Individual Movie Pricing: Enabled");
console.log("Screening-Specific Seat Booking: Enabled");
console.log("Booking Storage: LocalStorage");
console.log("Admin Authentication: Enabled");
console.log("Admin Interface: Dynamic Navigation Enabled");
console.log("Admin Booking Management: Ready");
console.log("Admin Screening Management: Ready");
console.log("Cinema Reports: Ready");
console.log("Kernel: Standby");
console.log("================================");
