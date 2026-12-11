export function GtsLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12.71 14.1924L3.10059 9.92188L14.3115 2.98145L12.71 14.1924Z"
        fill="#41A5EE"
        stroke="#41A5EE"
        strokeWidth="1.5"
      />
      <path
        d="M12.3164 15.6592L9.89844 20.9775L3.61328 11.791L12.3164 15.6592Z"
        stroke="#185ABD"
        strokeWidth="1.5"
      />
      <path
        d="M21.2783 13.96L14.1855 14.4668L15.7051 3.82812L21.2783 13.96Z"
        stroke="#2B7CD3"
        strokeWidth="1.5"
      />
      <path
        d="M11.752 20.5264L13.8105 15.9971L19.5742 15.585L11.752 20.5264Z"
        stroke="#103F91"
        strokeWidth="1.5"
        strokeLinejoin="miter"
        strokeMiterlimit="6"
      />
    </svg>
  );
}
