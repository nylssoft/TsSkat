export const controls = {
    create<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (text) element.textContent = text;
        parent.appendChild(element);
        return element;
    },
    createDiv(parent: HTMLElement, className?: string): HTMLDivElement {
        return this.create(parent, "div", className);
    },
    createSpan(parent: HTMLElement, className?: string, text?: string): HTMLSpanElement {
        return this.create(parent, "span", className, text);
    },
    createLabel(parent: HTMLElement, className?: string, text?: string): HTMLLabelElement {
        return this.create(parent, "label", className, text);
    },
    createButton(parent: HTMLElement, text: string, action?: (button: HTMLButtonElement) => void, value?: string, className = "btn btn-primary my-1 me-2"): HTMLButtonElement {
        const button = this.create(parent, "button", className, text);
        button.type = "button";
        button.title = text;
        if (value) button.value = value;
        if (action) button.addEventListener("click", () => action(button));
        return button;
    },
    createImg(parent: HTMLElement, className?: string, width?: number, height?: number, src?: string, title?: string, alt?: string): HTMLImageElement {
        const image = this.create(parent, "img", className);
        if (width) image.width = width;
        if (height) image.height = height;
        if (src) image.src = src;
        if (title) image.title = title;
        image.alt = alt || title || "";
        image.draggable = false;
        return image;
    },
    createA(parent: HTMLElement, className?: string, href?: string, text?: string, action?: () => void): HTMLAnchorElement {
        const anchor = this.create(parent, "a", className, text);
        if (href) anchor.href = href;
        if (action) anchor.addEventListener("click", event => { event.preventDefault(); action(); });
        return anchor;
    },
    createInputField(parent: HTMLElement, title: string, action?: () => void, className = "form-control mb-2", size?: number, maxLength?: number): HTMLInputElement {
        const input = this.create(parent, "input", className);
        input.title = title;
        input.setAttribute("aria-label", title);
        if (size) input.size = size;
        if (maxLength) input.maxLength = maxLength;
        if (action) input.addEventListener("keyup", event => { if (event.key === "Enter") action(); });
        return input;
    },
    createIconButton(parent: HTMLElement, title: string, action: (button: HTMLButtonElement) => void, icon: "plus-lg" | "dash-lg" | "chevron-left" | "chevron-right"): HTMLButtonElement {
        const button = this.createButton(parent, "", action, undefined, "btn btn-outline-secondary d-inline-flex align-items-center justify-content-center p-2");
        button.title = title;
        button.setAttribute("aria-label", title);
        this.create(button, "span", `bi bi-${icon} fs-4 lh-1`).setAttribute("aria-hidden", "true");
        return button;
    },
    createImageButton(parent: HTMLElement, title: string, action: (button: HTMLButtonElement) => void, image: string, size: number, className?: string): HTMLButtonElement {
        const button = this.create(parent, "button", className || "btn btn-outline-secondary");
        button.type = "button";
        button.title = title;
        button.setAttribute("aria-label", title);
        button.addEventListener("click", () => action(button));
        this.createImg(button, undefined, size, size, image, title);
        return button;
    },
    createCheckbox(parent: HTMLElement, id: string, name: string, text: string, checked: boolean, action?: (input: HTMLInputElement) => void, disabled?: boolean, className = "form-check form-check-inline"): HTMLInputElement {
        const container = this.createDiv(parent, className);
        const input = this.create(container, "input", "form-check-input");
        input.type = "checkbox";
        input.id = id;
        input.name = name;
        input.checked = !!checked;
        input.disabled = !!disabled;
        if (action) input.addEventListener("click", () => action(input));
        const label = this.create(container, "label", "form-check-label", text);
        label.htmlFor = id;
        return input;
    },
    createRadiobutton(parent: HTMLElement, id: string, name: string, value: string, text: string, checked: boolean, action?: (input: HTMLInputElement) => void, disabled?: boolean, className = "form-check form-check-inline"): HTMLInputElement {
        const container = this.createDiv(parent, className);
        const input = this.create(container, "input", "form-check-input");
        input.type = "radio";
        input.id = id;
        input.name = name;
        input.value = value;
        input.checked = !!checked;
        input.disabled = !!disabled;
        if (action) input.addEventListener("click", () => action(input));
        const label = this.create(container, "label", "form-check-label", text);
        label.htmlFor = id;
        return input;
    },
    createSelect(parent: HTMLElement, id: string, className: string, options: { name: string; value: string }[]): HTMLSelectElement {
        const select = this.create(parent, "select", className);
        select.id = id;
        select.name = id;
        for (const option of options) {
            const element = this.create(select, "option", undefined, option.name);
            element.value = option.value;
        }
        return select;
    },
    removeAllChildren(parent: HTMLElement): void {
        parent.replaceChildren();
    },
};
