interface SupermanLogoProps {
  className?: string;
}

export default function SupermanLogo({ className = "" }: SupermanLogoProps) {
  return (
    <div className={`relative ${className}`}>
      <svg
        width="40"
        height="40"
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="drop-shadow-lg"
      >
        {/* Cape */}
        <path
          d="M20 25 C15 30, 10 40, 12 50 C14 60, 18 70, 25 75 C30 78, 35 80, 40 82 L40 25 Z"
          fill="#DC2626"
          className="animate-pulse"
        />
        <path
          d="M80 25 C85 30, 90 40, 88 50 C86 60, 82 70, 75 75 C70 78, 65 80, 60 82 L60 25 Z"
          fill="#DC2626"
          className="animate-pulse"
        />
        
        {/* Body/Chest */}
        <ellipse cx="50" cy="45" rx="15" ry="20" fill="#1D4ED8" />
        
        {/* Superman Shield Background */}
        <path
          d="M35 35 L65 35 C67 35, 68 37, 67 39 L62 55 C61 57, 59 58, 57 58 L43 58 C41 58, 39 57, 38 55 L33 39 C32 37, 33 35, 35 35 Z"
          fill="#DC2626"
          stroke="#FCD34D"
          strokeWidth="2"
        />
        
        {/* Superman S Symbol */}
        <path
          d="M42 42 C44 40, 48 40, 50 42 C52 40, 56 40, 58 42 C58 44, 56 45, 54 45 L56 45 C58 45, 58 47, 56 47 L54 47 C56 47, 58 49, 58 51 C56 53, 52 53, 50 51 C48 53, 44 53, 42 51 C42 49, 44 47, 46 47 L44 47 C42 47, 42 45, 44 45 L46 45 C44 45, 42 44, 42 42 Z"
          fill="#FCD34D"
          stroke="#DC2626"
          strokeWidth="0.5"
        />
        
        {/* Head */}
        <circle cx="50" cy="25" r="8" fill="#F3E8AB" />
        
        {/* Hair */}
        <path
          d="M42 20 C44 18, 48 17, 50 17 C52 17, 56 18, 58 20 C58 22, 56 23, 54 23 C52 21, 48 21, 46 23 C44 23, 42 22, 42 20 Z"
          fill="#1F2937"
        />
        
        {/* Cape flow animation */}
        <path
          d="M15 30 C20 35, 25 40, 30 45"
          stroke="#B91C1C"
          strokeWidth="2"
          fill="none"
          className="animate-pulse"
          opacity="0.7"
        />
        <path
          d="M85 30 C80 35, 75 40, 70 45"
          stroke="#B91C1C"
          strokeWidth="2"
          fill="none"
          className="animate-pulse"
          opacity="0.7"
        />
      </svg>
    </div>
  );
}