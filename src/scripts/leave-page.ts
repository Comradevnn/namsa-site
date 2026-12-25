// "Leave this page" puts the weather in this page's place, so Back doesn't return here. A click that asks for a new tab
// stays what it is, and without this script the link still works.
for (const link of document.querySelectorAll<HTMLAnchorElement>("a[data-leave]"))
  link.addEventListener("click", (e) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    location.replace(link.href);
  });
