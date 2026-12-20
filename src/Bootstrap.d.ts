declare module "bootstrap/js/dist/collapse" {
    export default class Collapse {
        static getInstance(element: HTMLElement): Collapse | null;
        dispose(): void;
    }
}
