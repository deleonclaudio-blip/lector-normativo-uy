import { startTransition, type FormEvent } from "react";

/**
 * onSubmit para formularios con useActionState que no usa el reinicio automático de React 19:
 * ese reinicio vacía los campos (y vuelve los <select> a su opción por defecto) aunque el guardado falle.
 */
export function submitWithoutReset(action: (fd: FormData) => void) {
  return (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); // con el botón usado, si tiene nombre
    startTransition(() => action(fd));
  };
}
