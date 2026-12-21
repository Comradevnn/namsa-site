/* global document, window, PagefindUI */
// Starts Pagefind's UI on the search page and runs the ?q= query from the header form.
(function () {
  var el = document.getElementById("search");
  if (!el || typeof PagefindUI === "undefined") return;
  var base = el.getAttribute("data-base") || "/";
  var ui = new PagefindUI({
    element: "#search",
    bundlePath: base + "pagefind/",
    baseUrl: base,
    showImages: false,
    showSubResults: false,
    resetStyles: false,
    autofocus: false,
    translations: { placeholder: "Search guides and pages" },
  });
  var input = el.querySelector("input");
  if (input) {
    input.id = "search-input";
    var label = document.createElement("label");
    label.setAttribute("for", "search-input");
    label.textContent = "Search the hub";
    label.style.display = "block";
    label.style.fontWeight = "600";
    label.style.marginBottom = "0.25rem";
    input.parentNode.insertBefore(label, input);
  }
  var q = new URLSearchParams(window.location.search).get("q");
  if (q) ui.triggerSearch(q);
})();
