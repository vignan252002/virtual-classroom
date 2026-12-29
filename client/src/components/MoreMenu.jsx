import { DropdownMenu } from "../ui/dropdown-menu.tsx";
import { MoreIcon } from "./Icons.jsx";

// The "..." button with less used actions
export function MoreMenu({ label, items }) {
  return (
    <DropdownMenu
      className="page-colours" align="end" aria-label={label} items={items}
      trigger={({ triggerProps }) => (
        <button type="button" className="more" {...triggerProps} aria-label={label}><MoreIcon /></button>
      )}
    />
  );
}
