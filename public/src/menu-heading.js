const STYLESHEET = new URL("../controls.css", import.meta.url);

// A title that splits a menu into parts. On phones, where every menu sits in one sheet,
// the titles say which menu each part came from.
export function menuHeading(item) {
    const heading = document.createElement("p");
    heading.className = "menu-heading";
    heading.textContent = item.label;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = STYLESHEET;
    heading.prepend(link);
    return { el: heading, show() {} };
}
