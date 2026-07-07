// Renders a single success/error message, or nothing when there is no
// feedback. Used together with the useFeedback hook so every screen shows
// messages the same way.
export default function MessageBanner({ feedback }) {
  if (!feedback) return null;
  return <div className={`message ${feedback.type}`}>{feedback.text}</div>;
}
