import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { boot, type Catalog } from "./types";
export function Button({
  icon,
  label,
  onClick,
  active = false,
  disabled = false,
  className = "",
  children,
}: {
  icon?: IconName;
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      className={`button ${className} ${active ? "active" : ""}`}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      {...(active ? { "aria-pressed": true } : {})}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
export function Art({
  file,
  catalog,
  className = "",
  alt = "",
  priority = false,
}: {
  file?: string | null;
  catalog: Catalog;
  className?: string;
  alt?: string;
  priority?: boolean;
}) {
  const fallback = file?.startsWith("data:")
    ? file
    : file?.startsWith("/")
      ? file
      : file
        ? `${boot.config.apiOrigin}/media/${encodeURIComponent(file)}`
        : "/assets/coverlane-mark-v2.png";
  const [mountedAt] = useState(() => Date.now());
  const prepared =
    file && catalog.artwork && catalog.artwork.expiresAt > mountedAt + 10000
      ? catalog.artwork.urls[file]
      : null;
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <img
      className={className}
      src={failed === file ? fallback : prepared || fallback}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "auto"}
      onError={(e) => {
        if (failed !== file && prepared) {
          setFailed(file || null);
        } else if (
          e.currentTarget.getAttribute("src") !== "/assets/coverlane-mark-v2.png"
        ) {
          e.currentTarget.src = "/assets/coverlane-mark-v2.png";
        }
      }}
    />
  );
}
export function HeartArt({ className = "" }: { className?: string }) {
  return (
    <span className={`heart-art ${className}`}>
      <Icon name="heart" filled size={36} />
    </span>
  );
}
export function Modal({
  title,
  children,
  onClose,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const prior = document.activeElement as HTMLElement;
    const d = ref.current;
    d?.showModal();
    return () => {
      d?.close();
      prior?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <Button
        icon="close"
        label="Close"
        className="dialog-close icon-button"
        onClick={onClose}
      />
      {children}
    </dialog>
  );
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <Icon name="music" size={42} />
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {children}
    </div>
  );
}
