// Fills a message's blanks as a student types and copies it. Nothing is sent or stored, and typed words are only ever
// set as text.
import { shownBlank } from "../lib/worry-messages";

for (const message of document.querySelectorAll<HTMLElement>("[data-message]")) {
  const text = message.querySelector<HTMLElement>("[data-text]")!;
  const status = message.querySelector<HTMLElement>("[role='status']")!;
  const fields = [...message.querySelectorAll<HTMLInputElement>("[data-fills]")];
  const blanks = [...message.querySelectorAll<HTMLElement>("[data-blank]")];

  const fill = () => {
    for (const field of fields)
      for (const blank of blanks) if (blank.dataset.blank === field.dataset.fills) blank.textContent = shownBlank(field.dataset.fills!, field.value);
  };
  for (const field of fields)
    field.addEventListener("input", () => {
      fill();
      status.textContent = "";
    });

  message.querySelector("button")!.addEventListener("click", async () => {
    status.textContent = "";
    try {
      await navigator.clipboard.writeText(text.textContent);
      status.textContent = "Copied";
    } catch {
      getSelection()?.selectAllChildren(text);
      status.textContent = "This browser didn't let us copy. The message is selected: copy it yourself.";
    }
  });

  fill(); // a browser may bring typed words back
  for (const part of message.querySelectorAll<HTMLElement>("[data-needs-script]")) part.hidden = false;
}
