function Icon({ size = 22, children }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const Logo = () => (
  <svg width="28" height="28" viewBox="0 0 28 28" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="22" height="15" rx="2" />
    <path d="M9 24l5-5 5 5" />
    <path d="M8 10h8M8 14h5" />
  </svg>
);

export const VideoIcon = () => (
  <Icon><rect x="2" y="6" width="14" height="12" rx="2" /><path d="M16 10l6-3v10l-6-3z" /></Icon>
);
export const MicIcon = () => (
  <Icon><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Icon>
);
export const SpeakerIcon = ({ off }) => (
  <Icon><path d="M4 9v6h4l5 4V5L8 9H4z" />{off ? <path d="M17 9.5l5 5M22 9.5l-5 5" /> : <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />}</Icon>
);
export const HeadsetIcon = () => (
  <Icon><path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></Icon>
);
export const FullIcon = ({ off }) => (
  <Icon size={20}>{off ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}</Icon>
);
export const ScreenIcon = () => (
  <Icon><rect x="2" y="4" width="20" height="13" rx="2" /><path d="M8 21h8M12 14V8M9 10.5L12 7.5l3 3" /></Icon>
);
export const HandIcon = () => (
  <Icon>
    <path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 10V3.5a1.5 1.5 0 0 1 3 0V10M14 10V5a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 4 15l-.8-2.6a1.5 1.5 0 0 1 2.8-1L8 13" />
  </Icon>
);
export const LeaveIcon = () => (
  <Icon><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10" /></Icon>
);
export const LinkIcon = () => (
  <Icon size={18}><path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7L12 17" /></Icon>
);
export const BackIcon = () => <Icon size={18}><path d="M15 4l-8 8 8 8" /></Icon>;
export const CheckIcon = () => <Icon size={16}><path d="M4 13l5 5L20 6" /></Icon>;
export const MoreIcon = () => (
  <Icon size={20}><path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="4" /></Icon>
);
export const SunIcon = () => (
  <Icon size={16}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" /></Icon>
);
export const MoonIcon = () => <Icon size={16}><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" /></Icon>;
