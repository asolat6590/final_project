import { Fragment } from "react";

// Текст ответа ИИ в чате: минимальная разметка — **жирный** и переносы строк.
export default function ChatText({ text }) {
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : part
      )}
    </Fragment>
  ));
}
