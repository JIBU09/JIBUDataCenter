const searchPage = document.querySelector(".search-page");
const greetingElement = document.querySelector("#greeting");
const searchForm = document.querySelector(".search-form");
const searchInput = document.querySelector("#file-search");
const searchMessage = document.querySelector("#search-message");
const resultsPanel = document.querySelector("#results-panel");
const resultsTitle = document.querySelector("#results-title");
const resultsMeta = document.querySelector("#results-meta");
const resultsList = document.querySelector("#results-list");

const hour = new Date().getHours();
const greetings = hour < 12
  ? ["Good morning.", "Morning! Ready to find something?", "A fresh start. What are you looking for?"]
  : hour < 18
    ? ["Good afternoon.", "Hello there.", "What can we help you find?"]
    : ["Good evening.", "Evening! What are you looking for?", "Welcome back. Ready to search?"];

greetingElement.textContent = greetings[Math.floor(Math.random() * greetings.length)];

const searchState = {
  timer: null,
  controller: null,
  requestId: 0,
  activeQuery: "",
  resultQuery: "",
  results: [],
  count: 0,
  mode: "preview",
};

function showResults(data, query) {
  const allResults = Array.isArray(data.results) ? data.results : [];
  const count = Number.isInteger(data.count) ? data.count : allResults.length;
  const visibleResults = searchState.mode === "all" ? allResults : allResults.slice(0, 10);

  searchState.results = allResults;
  searchState.resultQuery = query;
  searchState.count = count;
  resultsPanel.hidden = false;
  resultsTitle.textContent = searchState.mode === "all" ? "Search results" : "Quick matches";

  if (searchState.mode === "all") {
    resultsMeta.textContent = `${count} ${count === 1 ? "match" : "matches"}`;
  } else if (count > visibleResults.length) {
    resultsMeta.textContent = `Showing ${visibleResults.length} of ${count} matches. Press Enter to see all.`;
  } else {
    resultsMeta.textContent = `${count} ${count === 1 ? "match" : "matches"}. Press Enter to view results.`;
  }

  resultsList.replaceChildren();
  if (visibleResults.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "No matching files found.";
    resultsList.append(emptyState);
    return;
  }

  for (const result of visibleResults) {
    const card = document.createElement("article");
    card.className = "result-card";

    const localUrl = getLocalFileUrl(result);
    const openLink = document.createElement("a");
    openLink.className = "result-open";
    openLink.href = localUrl;
    openLink.target = "_blank";
    openLink.rel = "noopener noreferrer";

    const fileMark = document.createElement("span");
    fileMark.className = "file-mark";
    fileMark.setAttribute("aria-hidden", "true");
    fileMark.textContent = "FILE";

    const details = document.createElement("div");
    details.className = "result-details";

    const filename = document.createElement("h2");
    filename.className = "result-filename";
    filename.textContent = result.filename || "Untitled file";

    const message = document.createElement("p");
    message.className = "result-message";
    message.textContent = result.message || "No message text";

    details.append(filename, message);
    openLink.append(fileMark, details);

    const copyButton = document.createElement("button");
    copyButton.className = "copy-link";
    copyButton.type = "button";
    copyButton.textContent = "Copy local link";
    copyButton.setAttribute("aria-label", `Copy local link for ${result.filename || "this file"}`);
    copyButton.addEventListener("click", () => copyLocalLink(copyButton, localUrl));

    card.append(openLink, copyButton);
    resultsList.append(card);
  }
}

function getLocalFileUrl(result) {
  if (typeof result.links?.local === "string" && result.links.local) {
    return result.links.local;
  }

  const url = new URL(`/file/${encodeURIComponent(result.permanentId)}`, window.location.origin);
  url.port = "3000";
  return url.href;
}

async function copyLocalLink(button, url) {
  const originalLabel = button.textContent;

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(url);
    } else {
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.append(field);
      field.select();
      const copied = document.execCommand("copy");
      field.remove();
      if (!copied) {
        throw new Error("The browser could not copy the link.");
      }
    }

    button.textContent = "Copied!";
    button.classList.add("is-copied");
  } catch {
    button.textContent = "Copy failed";
    searchMessage.textContent = "Could not copy the local link. Check your browser's clipboard permissions.";
  }

  window.setTimeout(() => {
    button.textContent = originalLabel;
    button.classList.remove("is-copied");
  }, 1800);
}

function showError(message) {
  resultsPanel.hidden = false;
  resultsTitle.textContent = "Search unavailable";
  resultsMeta.textContent = "";
  resultsList.replaceChildren();

  const errorMessage = document.createElement("p");
  errorMessage.className = "empty-state error-message";
  errorMessage.textContent = message;
  resultsList.append(errorMessage);
}

async function search(query) {
  if (searchState.controller) {
    searchState.controller.abort();
  }

  const requestId = ++searchState.requestId;
  const controller = new AbortController();
  searchState.controller = controller;
  searchState.activeQuery = query;
  searchMessage.textContent = "Searching…";
  resultsPanel.hidden = false;
  resultsTitle.textContent = searchState.mode === "all" ? "Search results" : "Quick matches";
  resultsMeta.textContent = "";
  resultsList.replaceChildren();

  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Search failed. Please try again.");
    }
    if (requestId !== searchState.requestId) {
      return;
    }

    searchState.controller = null;
    searchMessage.textContent = "";
    showResults(data, query);
  } catch (error) {
    if (error.name === "AbortError" || requestId !== searchState.requestId) {
      return;
    }
    searchState.controller = null;
    searchMessage.textContent = "";
    showError(error.message || "Search failed. Please try again.");
  }
}

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim();
  clearTimeout(searchState.timer);
  searchPage.classList.remove("has-results");
  searchState.mode = "preview";
  searchState.resultQuery = "";
  searchState.requestId += 1;

  if (searchState.controller) {
    searchState.controller.abort();
  }
  searchState.controller = null;

  if (!query) {
    searchState.requestId += 1;
    searchState.activeQuery = "";
    resultsPanel.hidden = true;
    resultsList.replaceChildren();
    searchMessage.textContent = "Search by filename or message text.";
    return;
  }

  searchMessage.textContent = "Searching…";
  resultsPanel.hidden = false;
  resultsTitle.textContent = "Quick matches";
  resultsMeta.textContent = "";
  resultsList.replaceChildren();
  searchState.timer = setTimeout(() => search(query), 250);
});

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = searchInput.value.trim();

  if (!query) {
    searchMessage.textContent = "Enter a search term to find files.";
    searchInput.focus();
    return;
  }

  clearTimeout(searchState.timer);
  searchState.mode = "all";
  searchPage.classList.add("has-results");
  searchMessage.textContent = "";

  if (searchState.resultQuery === query) {
    showResults({ results: searchState.results, count: searchState.count }, query);
    return;
  }

  if (searchState.activeQuery === query && searchState.controller) {
    return;
  }

  search(query);
});
