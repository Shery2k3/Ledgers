import { useId, useState, type ComponentProps } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({
  label,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  const [visible, show] = useState(false);
  const id = useId();
  return (
    <div className="passwordField">
      <label htmlFor={id}>{label}</label>
      <div>
        <input {...props} id={id} type={visible ? "text" : "password"} />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-controls={id}
          onClick={() => show(!visible)}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}
