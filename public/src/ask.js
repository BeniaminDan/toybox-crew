// A small card asking before anything that starts the site over: a question, a line on what
// happens, and two buttons, the main one last.
export class Ask {
    #card = null;

    constructor(host) {
        this.layer = document.createElement("div");
        this.layer.className = "ask-layer";
        // Taps on the card shouldn't also poke a block underneath.
        this.layer.addEventListener("pointerdown", (event) => event.stopPropagation());
        host.append(this.layer);
    }

    show(question, detail, { yesLabel, noLabel, yes, no = () => {} }) {
        this.close();
        const card = document.createElement("div");
        card.className = "ask-card";
        card.setAttribute("role", "alertdialog");
        const title = document.createElement("h2");
        title.textContent = question;
        const words = document.createElement("p");
        words.textContent = detail;
        const row = document.createElement("div");
        row.className = "ask-actions";
        row.append(this.#button(noLabel, "", no), this.#button(yesLabel, "main", yes));
        card.append(title, words, row);
        card.addEventListener("keydown", (event) => event.key === "Escape" && (this.close(), no()));
        this.layer.append(card);
        this.#card = card;
        requestAnimationFrame(() => card.classList.add("shown"));
        card.querySelector(".main").focus({ preventScroll: true });
    }

    close() {
        this.#card?.remove();
        this.#card = null;
    }

    #button(label, className, then) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = className;
        button.textContent = label;
        button.addEventListener("click", () => {
            this.close();
            then();
        });
        return button;
    }
}
