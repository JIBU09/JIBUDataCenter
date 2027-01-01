const greetingElement = document.querySelector("#greeting");
const searchForm = document.querySelector(".search-form");
const searchInput = document.querySelector("#file-search");
const searchMessage = document.querySelector("#search-message");

const hour = new Date().getHours();
const greetings = hour < 12
  ? ["Good morning.", "Morning! Ready to find something?", "A fresh start. What are you looking for?"]
  : hour < 18
    ? ["Good afternoon.", "Hello there.", "What can we help you find?"]
    : ["Good evening.", "Evening! What are you looking for?", "Welcome back. Ready to search?"];

greetingElement.textContent = greetings[Math.floor(Math.random() * greetings.length)];

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  searchMessage.textContent = searchInput.value.trim()
    ? "File search isn't connected yet."
    : "Enter a file name to search.";
});

searchInput.addEventListener("input", () => {
  searchMessage.textContent = "";
});