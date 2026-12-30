const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 960;

const memberGrid = document.querySelector("#member-grid");
const projectGrid = document.querySelector("#project-grid");
const emptyState = document.querySelector("#empty-state");
const projectsEmpty = document.querySelector("#projects-empty");
const noResults = document.querySelector("#no-results");
const appNotice = document.querySelector("#app-notice");
const memberSearch = document.querySelector("#member-search");
const memberCount = document.querySelector("#member-count");
const memberLabel = document.querySelector("#member-label");
const dialog = document.querySelector("#profile-dialog");
const memberDetailDialog = document.querySelector("#member-detail-dialog");
const memberDetailName = document.querySelector("#member-detail-name");
const memberDetailTagline = document.querySelector("#member-detail-tagline");
const memberDetailProject = document.querySelector("#member-detail-project");
const memberDetailInterest = document.querySelector("#member-detail-interest");
const memberDetailStoryTitle = document.querySelector("#member-detail-story-title");
const memberDetailDescription = document.querySelector("#member-detail-description");
const memberDetailLinks = document.querySelector("#member-detail-links");
const memberDetailEdit = document.querySelector("#member-detail-edit");
const memberDetailPortrait = document.querySelector("#member-detail-portrait");
const memberDetailPhoto = document.querySelector("#member-detail-photo");
const memberDetailMonogram = document.querySelector("#member-detail-monogram");
const memberDetailCaption = document.querySelector("#member-detail-caption");
const form = document.querySelector("#profile-form");
const photoInput = document.querySelector("#photo-input");
const photoFilename = document.querySelector("#photo-filename");
const photoPreview = document.querySelector("#photo-preview");
const formFeedback = document.querySelector("#form-feedback");
const submitLabel = document.querySelector("#submit-label");
const submitButton = form.querySelector('button[type="submit"]');
const themeToggle = document.querySelector("#theme-toggle");
const decorationsToggle = document.querySelector("#decorations-toggle");
const seasonalEffects = document.querySelector("#seasonal-effects");
const seasonLabel = document.querySelector("#season-label");
const authGuest = document.querySelector("#auth-guest");
const authUser = document.querySelector("#auth-user");
const authUserName = document.querySelector("#auth-user-name");
const signInToggle = document.querySelector("#sign-in-toggle");
const authDropdown = document.querySelector("#auth-dropdown");
const googleSignIn = document.querySelector("#google-sign-in");
const githubSignIn = document.querySelector("#github-sign-in");
const authSetupNote = document.querySelector("#auth-setup-note");
const signOutButton = document.querySelector("#sign-out-button");
const calendarDays = document.querySelector("#calendar-days");
const calendarMonthLabel = document.querySelector("#calendar-month");
const previousMonthButton = document.querySelector("#previous-month");
const nextMonthButton = document.querySelector("#next-month");
const festivalFeature = document.querySelector("#festival-feature");
const festivalTimeline = document.querySelector("#festival-timeline");

const FESTIVALS = [
  { date: "2027-01-01", name: "New Year’s Day", place: "Worldwide", detail: "A fresh page, celebrated in many different ways." },
  { date: "2027-02-06", name: "Lunar New Year", place: "East and Southeast Asia", detail: "The start of the lunar new year; traditions vary across communities." },
  { date: "2027-03-08", name: "International Women’s Day", place: "Worldwide", detail: "A day to celebrate women and keep working toward equality." },
  { date: "2027-03-20", name: "Nowruz", place: "West and Central Asia", detail: "Persian New Year, celebrated around the spring equinox." },
  { date: "2027-03-22", name: "Holi · expected date", place: "India and communities worldwide", detail: "The spring festival of colors; confirm the local observance date." },
  { date: "2027-04-22", name: "Earth Day", place: "Worldwide", detail: "A shared moment to care for the planet we call home." },
  { date: "2027-05-01", name: "May Day", place: "Worldwide", detail: "A springtime festival and a day recognizing workers." },
  { date: "2027-06-09", name: "Dragon Boat Festival", place: "China and East Asian communities", detail: "A traditional festival marked by dragon boat races and zongzi." },
  { date: "2027-06-21", name: "International Day of Yoga", place: "Worldwide", detail: "A day for movement, breath, and making a little space." },
  { date: "2027-09-15", name: "Mid-Autumn Festival", place: "East and Southeast Asia", detail: "A harvest celebration often shared with mooncakes and family." },
  { date: "2027-10-29", name: "Diwali · expected date", place: "India and communities worldwide", detail: "The festival of lights; lunar dates and local observances can vary." },
  { date: "2027-11-01", name: "Day of the Dead begins", place: "Mexico and Mexican communities", detail: "A remembrance celebration that continues through November 2." },
  { date: "2027-12-25", name: "Christmas Day", place: "Worldwide", detail: "A Christian holiday and a cultural celebration in many places." }
];

let members = [];
let currentUser = null;
let authProviders = { google: false, github: false };
let editingId = null;
let selectedMember = null;
let draftPhoto = "";
let previewUrl = "";
const initialCalendarDate = new Date();
let calendarYear = initialCalendarDate.getFullYear();
let calendarMonth = initialCalendarDate.getMonth();
let selectedCalendarDate = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(initialCalendarDate.getDate()).padStart(2, "0")}`;
let seasonalSignature = "";
let decorationsEnabled = true;

const SEASON_PARTICLES = {
  winter: { className: "seasonal-snow", symbol: "❄", count: 22 },
  spring: { className: "seasonal-petal", symbol: "✿", count: 16 },
  summer: { className: "seasonal-spark", symbol: "✧", count: 13 },
  autumn: { className: "seasonal-leaf", symbol: "❧", count: 15 }
};

function getSeason(date) {
  const month = date.getMonth();
  if (month === 11 || month <= 1) return "winter";
  if (month <= 4) return "spring";
  if (month <= 7) return "summer";
  return "autumn";
}

function getFestivalDecoration(date) {
  const month = date.getMonth();
  const day = date.getDate();
  if ((month === 11 && day >= 29) || (month === 0 && day <= 2)) {
    return { id: "new-year", label: "New Year" };
  }
  if (month === 11 && day >= 24 && day <= 26) {
    return { id: "christmas", label: "Christmas" };
  }

  const dateKey = `${date.getFullYear()}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const festival = FESTIVALS.find((entry) => entry.date === dateKey);
  if (!festival) return null;

  const cleanName = festival.name.replace(" · expected date", "");
  const id = /holi/i.test(cleanName)
    ? "holi"
    : /diwali/i.test(cleanName)
      ? "diwali"
      : /lunar new year/i.test(cleanName)
        ? "lunar-new-year"
        : /christmas/i.test(cleanName)
          ? "christmas"
          : "festival";
  return { id, label: cleanName };
}

function makeSeasonParticle(className, symbol, index, count) {
  const particle = document.createElement("span");
  particle.className = className;
  particle.textContent = symbol;
  particle.style.setProperty("--x", `${Math.random() * 100}%`);
  particle.style.setProperty("--drift", `${Math.round(Math.random() * 150 - 75)}px`);
  particle.style.setProperty("--duration", `${8 + Math.random() * 13}s`);
  particle.style.setProperty("--delay", `${-Math.random() * 18}s`);
  particle.style.setProperty("--size", `${10 + Math.random() * 11}px`);
  particle.style.setProperty("--still-y", `${8 + (index / count) * 82}%`);
  return particle;
}

function addFestivalEffects(fragment, festival) {
  if (!festival) return;
  const decorations = {
    "new-year": { className: "festival-confetti", symbol: "✦", count: 14 },
    holi: { className: "festival-color", symbol: "●", count: 18 },
    diwali: { className: "festival-lamp", symbol: "✧", count: 14 },
    "lunar-new-year": { className: "festival-lantern", symbol: "✦", count: 12 },
    christmas: { className: "festival-lamp", symbol: "✧", count: 10 },
    festival: { className: "festival-confetti", symbol: "✧", count: 8 }
  };
  const decoration = decorations[festival.id];
  if (decoration) {
    for (let index = 0; index < decoration.count; index += 1) {
      const particle = makeSeasonParticle(
        decoration.className,
        decoration.symbol,
        index,
        decoration.count
      );
      particle.style.setProperty(
        "--tone",
        ["#bd3229", "#e27459", "#d7ad64", "#e8c1b6"][index % 4]
      );
      fragment.append(particle);
    }
  }

  if (festival.id === "new-year") {
    ["18%", "50%", "82%"].forEach((x, index) => {
      const firework = document.createElement("span");
      firework.className = "seasonal-firework";
      firework.style.setProperty("--x", x);
      firework.style.setProperty("--y", ["28%", "18%", "36%"][index]);
      firework.style.setProperty(
        "--spark",
        ["#e27459", "#d7ad64", "#f0d7cf"][index]
      );
      firework.style.setProperty("--delay", `${index * -1.1}s`);
      fragment.append(firework);
    });
  }
}

function updateSeasonalDecorations(date = new Date()) {
  if (!decorationsEnabled) return;
  const season = getSeason(date);
  const festival = getFestivalDecoration(date);
  const dayKey = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  const signature = `${dayKey}:${season}:${festival ? festival.id : ""}`;
  if (signature === seasonalSignature) return;
  seasonalSignature = signature;

  document.body.dataset.season = season;
  if (festival) {
    seasonalEffects.dataset.festival = festival.id;
    seasonLabel.textContent = `· ${season.toUpperCase()} / ${festival.label.toUpperCase()}`;
  } else {
    delete seasonalEffects.dataset.festival;
    seasonLabel.textContent = `· ${season.toUpperCase()} EDITION`;
  }
  seasonalEffects.dataset.season = season;

  const fragment = document.createDocumentFragment();
  const decoration = SEASON_PARTICLES[season];
  for (let index = 0; index < decoration.count; index += 1) {
    fragment.append(makeSeasonParticle(
      decoration.className,
      decoration.symbol,
      index,
      decoration.count
    ));
  }
  addFestivalEffects(fragment, festival);
  seasonalEffects.replaceChildren(fragment);
}

function setDecorationsEnabled(enabled, persist = true) {
  decorationsEnabled = enabled;
  decorationsToggle.setAttribute("aria-pressed", String(enabled));
  decorationsToggle.setAttribute(
    "aria-label",
    enabled ? "Turn off seasonal decorations" : "Turn on seasonal decorations"
  );
  decorationsToggle.title = enabled
    ? "Turn off seasonal decorations"
    : "Turn on seasonal decorations";
  decorationsToggle.textContent = enabled ? "✦" : "○";
  seasonalEffects.hidden = !enabled;
  seasonalSignature = "";

  if (enabled) updateSeasonalDecorations();
  else seasonalEffects.replaceChildren();

  if (persist) {
    try {
      localStorage.setItem("squad140-decorations", enabled ? "on" : "off");
    } catch (error) {
      showNotice(`Decorations changed, but this browser could not save the preference: ${error.message}`);
    }
  }
}

function initializeSeasonalDecorations() {
  let enabled = true;
  try {
    enabled = localStorage.getItem("squad140-decorations") !== "off";
  } catch (error) {
    showNotice(`Could not load the decoration preference: ${error.message}`);
  }
  setDecorationsEnabled(enabled, false);
  window.setInterval(updateSeasonalDecorations, 60 * 60 * 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) updateSeasonalDecorations();
  });
}

function showNotice(message) {
  appNotice.textContent = message;
  appNotice.hidden = false;
}

function setTheme(theme, persist = true) {
  document.body.dataset.theme = theme;
  const isDark = theme === "dark";
  themeToggle.setAttribute("aria-pressed", String(isDark));
  themeToggle.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to dark mode");
  themeToggle.textContent = isDark ? "☼" : "◐";
  document.querySelector('meta[name="theme-color"]').content = isDark ? "#181513" : "#f6f3ed";
  if (persist) {
    try {
      localStorage.setItem("squad140-theme", theme);
    } catch (error) {
      showNotice(`Theme changed, but this browser could not save the preference: ${error.message}`);
    }
  }
}

function initializeTheme() {
  let theme = "light";
  try {
    const savedTheme = localStorage.getItem("squad140-theme");
    if (savedTheme === "light" || savedTheme === "dark") theme = savedTheme;
  } catch (error) {
    showNotice(`Could not load the saved theme preference: ${error.message}`);
  }
  setTheme(theme, false);
}

function setAuthMenuOpen(isOpen) {
  authDropdown.hidden = !isOpen;
  signInToggle.setAttribute("aria-expanded", String(isOpen));
}

function renderAuth() {
  const signedIn = Boolean(currentUser);
  authGuest.hidden = signedIn;
  authUser.hidden = !signedIn;
  googleSignIn.hidden = !authProviders.google;
  githubSignIn.hidden = !authProviders.github;
  authSetupNote.hidden = authProviders.google || authProviders.github;
  if (currentUser) {
    authUserName.textContent = `${currentUser.name} · ${currentUser.provider}`;
  }
  setAuthMenuOpen(false);
}

function showSignInMenu() {
  if (authGuest.hidden) return;
  setAuthMenuOpen(true);
  signInToggle.focus();
}

function showFormError(message) {
  formFeedback.textContent = message;
  formFeedback.hidden = false;
}

function clearFormError() {
  formFeedback.textContent = "";
  formFeedback.hidden = true;
}

function validMember(member) {
  return member
    && typeof member.id === "string"
    && typeof member.name === "string"
    && typeof member.project === "string"
    && typeof member.tagline === "string"
    && typeof member.description === "string"
    && typeof member.github === "string"
    && typeof member.projectUrl === "string"
    && typeof member.photo === "string";
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function makeExternalLink(url, label, className) {
  const link = makeElement("a", className, label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function safeUrl(value) {
  if (!value) return "";
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

function makeMemberCard(member, index) {
  const card = makeElement("article", "member-card");
  card.setAttribute("aria-label", `Profile for ${member.name}`);
  card.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a, button")) return;
    openMemberDetails(member);
  });
  const photo = makeElement("div", "member-photo");
  const number = makeElement("span", "member-number", `S140 / ${String(index + 1).padStart(2, "0")}`);
  const monogram = makeElement("span", "member-monogram", member.name.trim().charAt(0).toUpperCase());
  photo.append(number, monogram);

  if (member.photo) {
    const image = document.createElement("img");
    image.src = member.photo;
    image.alt = `Portrait of ${member.name}`;
    photo.append(image);
  }

  const details = makeElement("div", "member-details");
  const heading = makeElement("div", "member-heading");
  heading.append(makeElement("h3", "", member.name));
  const tagline = makeElement("p", "member-tagline", member.tagline || "Squad 140 · Kalvium");
  details.append(heading, tagline, makeElement("div", "card-divider"));

  const projectKicker = makeElement("p", "project-kicker", "A project I love");
  const projectName = makeElement("p", "member-project-title", member.project);
  const description = makeElement("p", "member-project-description", member.description || "A little something made with curiosity.");
  details.append(projectKicker, projectName, description);

  const links = makeElement("div", "member-links");
  const view = makeElement("button", "member-view-link", "View profile");
  view.type = "button";
  view.append(makeElement("span", "", "↗"));
  view.addEventListener("click", () => openMemberDetails(member));
  links.append(view);

  const github = safeUrl(member.github);
  const projectUrl = safeUrl(member.projectUrl);
  if (github) links.append(makeExternalLink(github, "GitHub ↗", "member-link"));
  if (projectUrl) links.append(makeExternalLink(projectUrl, "See project ↗", "member-link"));

  const edit = makeElement("button", "edit-link", "Edit");
  edit.type = "button";
  if (member.canEdit) {
    edit.append(makeElement("span", "", "↗"));
    edit.addEventListener("click", () => openForm(member));
  } else if (!currentUser) {
    edit.textContent = "Sign in to edit";
    edit.addEventListener("click", showSignInMenu);
  } else {
    edit.textContent = "Owner only";
    edit.disabled = true;
    edit.title = "Ask the yearbook admin to map this profile to its verified owner email.";
  }
  links.append(edit);
  details.append(links);
  card.append(photo, details);
  return card;
}

function openMemberDetails(member) {
  selectedMember = member;
  const tagline = member.tagline || "Squad 140 · Kalvium";
  const project = member.project || "A project in progress";
  memberDetailName.textContent = member.name;
  memberDetailTagline.textContent = tagline;
  memberDetailProject.textContent = project;
  memberDetailInterest.textContent = member.tagline || "Building good things";
  memberDetailStoryTitle.textContent = project;
  memberDetailDescription.textContent = member.description || "A little something made with curiosity.";
  memberDetailCaption.textContent = member.name;
  memberDetailMonogram.textContent = member.name.trim().charAt(0).toUpperCase() || "140";
  memberDetailPortrait.dataset.tone = String(Math.max(0, members.indexOf(member)) % 3);

  if (member.photo) {
    memberDetailPhoto.src = member.photo;
    memberDetailPhoto.alt = `Portrait of ${member.name}`;
    memberDetailPhoto.hidden = false;
    memberDetailMonogram.hidden = true;
  } else {
    memberDetailPhoto.removeAttribute("src");
    memberDetailPhoto.alt = "";
    memberDetailPhoto.hidden = true;
    memberDetailMonogram.hidden = false;
  }

  const github = safeUrl(member.github);
  const projectUrl = safeUrl(member.projectUrl);
  const links = [];
  if (github) links.push(makeExternalLink(github, "GitHub profile ↗", "member-detail-link"));
  if (projectUrl) links.push(makeExternalLink(projectUrl, "Open project ↗", "member-detail-link"));
  if (links.length === 0) {
    links.push(makeElement("p", "member-detail-no-links", "No links added yet."));
  }
  memberDetailLinks.replaceChildren(...links);
  memberDetailEdit.hidden = !member.canEdit;
  memberDetailDialog.showModal();
  document.body.classList.add("dialog-open");
}

function closeMemberDetails() {
  if (memberDetailDialog.open) memberDetailDialog.close();
  document.body.classList.remove("dialog-open");
  selectedMember = null;
}

function makeProjectCard(member, index) {
  const card = makeElement("article", "project-card");
  card.append(makeElement("div", "project-card-number", String(index + 1).padStart(2, "0")));
  const content = document.createElement("div");
  content.append(
    makeElement("p", "project-kicker", `BUILT BY ${member.name.toUpperCase()}`),
    makeElement("h3", "", member.project),
    makeElement("p", "project-card-description", member.description || "A little something made with curiosity.")
  );
  const linkUrl = safeUrl(member.projectUrl) || safeUrl(member.github);
  if (linkUrl) content.append(makeExternalLink(linkUrl, "Take a look ↗", "project-card-link"));
  card.append(content);
  return card;
}

function render() {
  const query = memberSearch.value.trim().toLocaleLowerCase();
  const visibleMembers = members.filter((member) => (
    `${member.name} ${member.tagline} ${member.project} ${member.description}`.toLocaleLowerCase().includes(query)
  ));
  const projects = members.filter((member) => (
    `${member.project} ${member.name} ${member.description}`.toLocaleLowerCase().includes(query)
  ));

  memberCount.textContent = String(members.length).padStart(2, "0");
  memberLabel.textContent = members.length === 1 ? "classmate" : "classmates";
  memberGrid.replaceChildren(...visibleMembers.map((member) => makeMemberCard(member, members.indexOf(member))));
  projectGrid.replaceChildren(...projects.map((member) => makeProjectCard(member, members.indexOf(member))));

  const isSearching = query.length > 0;
  emptyState.hidden = members.length > 0;
  memberGrid.hidden = visibleMembers.length === 0;
  noResults.hidden = !isSearching || visibleMembers.length > 0;
  projectsEmpty.hidden = members.length > 0 || isSearching;
  projectGrid.hidden = projects.length === 0;
}

function festivalDateParts(date) {
  const [year, month, day] = date.split("-").map(Number);
  return { year, month: month - 1, day };
}

function formatFestivalDate(date, options) {
  const parts = festivalDateParts(date);
  return new Intl.DateTimeFormat("en", options).format(
    new Date(parts.year, parts.month, parts.day)
  );
}

function renderCalendar() {
  const monthDate = new Date(calendarYear, calendarMonth, 1);
  const today = new Date();
  const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  calendarMonthLabel.textContent = new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric"
  }).format(monthDate);

  const firstDay = (monthDate.getDay() + 6) % 7;
  const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
  const entries = [];
  for (let index = 0; index < firstDay; index += 1) {
    const empty = makeElement("span", "calendar-empty");
    empty.setAttribute("role", "gridcell");
    empty.setAttribute("aria-hidden", "true");
    entries.push(empty);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const matchingFestivals = FESTIVALS.filter((festival) => festival.date === date);
    const cell = makeElement("button", "calendar-day", String(day));
    cell.type = "button";
    cell.setAttribute("role", "gridcell");
    const dateLabel = matchingFestivals.length
      ? `${formatFestivalDate(date, { weekday: "long", month: "long", day: "numeric" })}: ${matchingFestivals.map((festival) => festival.name).join(", ")}`
      : formatFestivalDate(date, { weekday: "long", month: "long", day: "numeric" });
    cell.setAttribute("aria-label", date === todayDate ? `${dateLabel}, today` : dateLabel);
    if (matchingFestivals.length) {
      cell.classList.add("has-festival");
      cell.title = matchingFestivals.map((festival) => festival.name).join(", ");
    }
    if (date === todayDate) {
      cell.classList.add("is-today");
      cell.setAttribute("aria-current", "date");
    }
    if (date === selectedCalendarDate) {
      cell.classList.add("is-selected");
      cell.setAttribute("aria-selected", "true");
    }
    cell.addEventListener("click", () => {
      selectedCalendarDate = date;
      renderCalendar();
      renderFestivalTimeline();
    });
    entries.push(cell);
  }

  while (entries.length % 7 !== 0) {
    const empty = makeElement("span", "calendar-empty");
    empty.setAttribute("role", "gridcell");
    empty.setAttribute("aria-hidden", "true");
    entries.push(empty);
  }
  calendarDays.replaceChildren(...entries);
}

function renderFestivalTimeline() {
  const selectedFestival = FESTIVALS.find((festival) => festival.date === selectedCalendarDate);
  const selectedDateLabel = formatFestivalDate(selectedCalendarDate, {
    month: "short",
    day: "numeric"
  });
  festivalFeature.replaceChildren(
    makeElement("span", "festival-feature-date", selectedDateLabel),
    makeElement("div", "festival-feature-copy")
  );
  const featureCopy = festivalFeature.querySelector(".festival-feature-copy");
  featureCopy.append(
    makeElement("p", "festival-feature-title", selectedFestival ? selectedFestival.name : "A day of your own"),
    makeElement("p", "festival-feature-detail", selectedFestival
      ? `${selectedFestival.place} · ${selectedFestival.detail}`
      : "No festival is listed for this date. Add a little celebration of your own.")
  );

  festivalTimeline.replaceChildren(...FESTIVALS.map((festival) => {
    const item = document.createElement("li");
    const button = makeElement("button", "festival-event");
    button.type = "button";
    button.setAttribute("aria-label", `${formatFestivalDate(festival.date, {
      month: "long",
      day: "numeric"
    })}: ${festival.name}, ${festival.place}`);
    if (festival.date === selectedCalendarDate) {
      button.classList.add("is-selected");
      button.setAttribute("aria-current", "date");
    }
    button.append(
      makeElement("span", "festival-event-date", formatFestivalDate(festival.date, {
        month: "short",
        day: "numeric"
      })),
      makeElement("span", "festival-event-copy")
    );
    const copy = button.querySelector(".festival-event-copy");
    copy.append(
      makeElement("span", "festival-event-title", festival.name),
      makeElement("span", "festival-event-place", festival.place)
    );
    button.addEventListener("click", () => {
      const parts = festivalDateParts(festival.date);
      calendarYear = parts.year;
      calendarMonth = parts.month;
      selectedCalendarDate = festival.date;
      renderCalendar();
      renderFestivalTimeline();
    });
    item.append(button);
    return item;
  }));
}

function clearPreviewUrl() {
  if (previewUrl) {
    URL.revokeObjectURL(previewUrl);
    previewUrl = "";
  }
}

function setPhotoPreview(file) {
  clearPreviewUrl();
  if (!file) {
    photoPreview.removeAttribute("src");
    photoPreview.hidden = true;
    photoFilename.textContent = editingId && draftPhoto ? "Current photo kept unless you choose another" : "Choose a photo (JPG, PNG or WebP; up to 8 MB)";
    return;
  }
  previewUrl = URL.createObjectURL(file);
  photoPreview.src = previewUrl;
  photoPreview.hidden = false;
  photoFilename.textContent = file.name;
}

function openForm(member) {
  if (!currentUser) {
    showNotice("Sign in with Google or GitHub to add a profile or edit your own.");
    showSignInMenu();
    return;
  }
  editingId = member ? member.id : null;
  draftPhoto = member ? member.photo : "";
  clearFormError();
  form.reset();

  if (member) {
    form.elements.name.value = member.name;
    form.elements.tagline.value = member.tagline;
    form.elements.project.value = member.project;
    form.elements.description.value = member.description;
    form.elements.github.value = member.github;
    form.elements.projectUrl.value = member.projectUrl;
    submitLabel.textContent = "Save changes";
    if (member.photo) {
      photoPreview.src = member.photo;
      photoPreview.hidden = false;
      photoFilename.textContent = "Current photo kept unless you choose another";
    } else {
      setPhotoPreview(null);
    }
  } else {
    submitLabel.textContent = "Save your page";
    setPhotoPreview(null);
  }

  dialog.showModal();
  document.body.classList.add("dialog-open");
  form.elements.name.focus();
}

function closeForm() {
  dialog.close();
  document.body.classList.remove("dialog-open");
  clearPreviewUrl();
}

function resizeImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return Promise.reject(new Error("Choose a JPG, PNG, or WebP image."));
  }
  if (file.size > MAX_PHOTO_BYTES) {
    return Promise.reject(new Error("That image is over 8 MB. Choose a smaller photo."));
  }

  return createImageBitmap(file).then((bitmap) => {
    const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      throw new Error("Your browser could not prepare that image. Try another photo.");
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("Your browser could not prepare that image. Try another photo."));
          return;
        }
        const reader = new FileReader();
        reader.addEventListener("load", () => resolve(reader.result));
        reader.addEventListener("error", () => reject(new Error("Could not read the resized photo.")));
        reader.readAsDataURL(blob);
      }, "image/jpeg", 0.82);
    });
  });
}

async function loadMembers() {
  const response = await fetch("/api/students");
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || `Server returned HTTP ${response.status}.`);
  }
  if (!Array.isArray(result) || !result.every(validMember)) {
    throw new Error("The server returned student data in an unexpected format.");
  }
  members = result;
  render();
}

async function loadSession() {
  const response = await fetch("/api/session");
  const result = await response.json();
  if (!response.ok || !result.providers) {
    throw new Error(result.error || `Server returned HTTP ${response.status}.`);
  }
  currentUser = result.user;
  authProviders = result.providers;
  renderAuth();
}

async function saveMember(member) {
  const response = await fetch(
    editingId ? `/api/students/${encodeURIComponent(editingId)}` : "/api/students",
    {
      method: editingId ? "PUT" : "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(member)
    }
  );
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.error || `Server returned HTTP ${response.status}.`);
  }
  if (!validMember(result.student)) {
    throw new Error("The server did not return a valid saved student.");
  }
  return result.student;
}

document.querySelectorAll("[data-open-form]").forEach((button) => {
  button.addEventListener("click", () => openForm(null));
});

themeToggle.addEventListener("click", () => {
  setTheme(document.body.dataset.theme === "dark" ? "light" : "dark");
});

decorationsToggle.addEventListener("click", () => {
  setDecorationsEnabled(!decorationsEnabled);
});

signInToggle.addEventListener("click", () => {
  setAuthMenuOpen(authDropdown.hidden);
});

signOutButton.addEventListener("click", async () => {
  signOutButton.disabled = true;
  try {
    const response = await fetch("/auth/logout", { method: "POST" });
    const result = await response.json();
    if (!response.ok || !result.ok) {
      throw new Error(result.error || `Server returned HTTP ${response.status}.`);
    }
    window.location.assign("/");
  } catch (error) {
    showNotice(`Could not sign out: ${error.message}`);
  } finally {
    signOutButton.disabled = false;
  }
});

previousMonthButton.addEventListener("click", () => {
  if (calendarMonth === 0) {
    calendarYear -= 1;
    calendarMonth = 11;
  } else {
    calendarMonth -= 1;
  }
  selectedCalendarDate = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-01`;
  renderCalendar();
  renderFestivalTimeline();
});

nextMonthButton.addEventListener("click", () => {
  if (calendarMonth === 11) {
    calendarYear += 1;
    calendarMonth = 0;
  } else {
    calendarMonth += 1;
  }
  selectedCalendarDate = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-01`;
  renderCalendar();
  renderFestivalTimeline();
});

document.querySelector("#close-dialog").addEventListener("click", closeForm);
document.querySelector("#close-member-detail").addEventListener("click", closeMemberDetails);
memberDetailEdit.addEventListener("click", () => {
  if (!selectedMember) return;
  const member = selectedMember;
  closeMemberDetails();
  openForm(member);
});
memberDetailDialog.addEventListener("close", () => {
  document.body.classList.remove("dialog-open");
  selectedMember = null;
});
memberDetailDialog.addEventListener("click", (event) => {
  if (event.target === memberDetailDialog) closeMemberDetails();
});
dialog.addEventListener("close", () => {
  document.body.classList.remove("dialog-open");
  clearPreviewUrl();
});

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) closeForm();
});

photoInput.addEventListener("change", () => {
  clearFormError();
  const file = photoInput.files[0];
  if (!file) {
    setPhotoPreview(null);
    return;
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    photoInput.value = "";
    showFormError("Choose a JPG, PNG, or WebP image.");
    return;
  }
  if (file.size > MAX_PHOTO_BYTES) {
    photoInput.value = "";
    showFormError("That image is over 8 MB. Choose a smaller photo.");
    return;
  }
  setPhotoPreview(file);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearFormError();
  submitButton.disabled = true;
  submitLabel.textContent = "Saving...";
  const data = new FormData(form);
  const selectedFile = photoInput.files[0];
  let photo = draftPhoto;

  try {
    if (selectedFile) {
      photo = await resizeImage(selectedFile);
    }

    const member = {
      name: String(data.get("name")).trim(),
      tagline: String(data.get("tagline")).trim(),
      project: String(data.get("project")).trim(),
      description: String(data.get("description")).trim(),
      github: String(data.get("github")).trim(),
      projectUrl: String(data.get("projectUrl")).trim(),
      photo: photo || ""
    };
    const savedMember = await saveMember(member);
    const wasEditing = Boolean(editingId);
    members = wasEditing
      ? members.map((existing) => existing.id === savedMember.id ? savedMember : existing)
      : [...members, savedMember];
    render();
    closeForm();
    memberSearch.value = "";
    render();
    showNotice(wasEditing
      ? "Student profile updated on the Squad 140 server."
      : "Student profile saved to the Squad 140 server.");
  } catch (error) {
    const message = error instanceof TypeError
      ? 'Cannot reach the yearbook server. Run "npm start" and open http://127.0.0.1:3000.'
      : error.message;
    showFormError(`Could not save your profile: ${message}`);
  } finally {
    submitButton.disabled = false;
    submitLabel.textContent = editingId ? "Save changes" : "Save your page";
  }
});

memberSearch.addEventListener("input", render);

document.addEventListener("click", (event) => {
  if (
    !event.target.closest(".auth-widget")
    && !event.target.closest(".edit-link")
    && !event.target.closest("[data-open-form]")
  ) {
    setAuthMenuOpen(false);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !dialog.open && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    memberSearch.focus();
  }
  if (event.key === "Escape") setAuthMenuOpen(false);
});

initializeTheme();
initializeSeasonalDecorations();
renderCalendar();
renderFestivalTimeline();
render();

async function initializePage() {
  if (window.location.hostname.endsWith(".github.io")) {
    renderAuth();
    authSetupNote.textContent = "Sign-in requires the Node.js server. GitHub Pages only hosts static files.";
    emptyState.querySelector(".eyebrow").textContent = "Server not connected";
    emptyState.querySelector("h3").textContent = "Yearbook data is unavailable.";
    emptyState.querySelector("p:not(.eyebrow)").textContent = "Deploy the app to Render to load classmates and enable sign-in.";
    emptyState.querySelectorAll("[data-open-form]").forEach((button) => {
      button.hidden = true;
    });
    showNotice("GitHub Pages cannot run the yearbook API. Deploy the Node.js app to Render to enable profile data and sign-in.");
    return;
  }

  try {
    await loadSession();
  } catch (error) {
    currentUser = null;
    authProviders = { google: false, github: false };
    renderAuth();
    authSetupNote.textContent = "Sign-in status could not be loaded. Refresh and try again.";
    showNotice(`Could not load sign-in status: ${error.message}`);
  }
  await loadMembers();
  const url = new URL(window.location.href);
  if (url.searchParams.get("signin") === "failed") {
    showNotice("Sign-in did not finish. Check the OAuth provider settings and callback URL, then try again.");
    url.searchParams.delete("signin");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }
}

initializePage().catch((error) => {
  showNotice(`Could not load the yearbook. Start the website with "npm start". ${error.message}`);
});
