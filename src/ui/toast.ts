export type ShowToast = (message: string) => void;

const VISIBLE_MILLISECONDS = 2600;

export function createToast(element: HTMLElement): ShowToast {
  let timer: number | undefined;
  return (message) => {
    element.textContent = message;
    element.classList.add("show");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => element.classList.remove("show"), VISIBLE_MILLISECONDS);
  };
}
