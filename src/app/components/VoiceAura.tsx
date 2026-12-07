import { useId } from "react";

const LISTENING = "M22 5.5C31 5.4 38 12.4 38.3 21C38.7 30.1 30.8 37.9 22.2 38.2C13.3 38.7 5.4 31.4 5.6 22.2C5.7 13 13.4 5.7 22 5.5Z";

const CONTOURS = {
  idle: LISTENING,
  listening: LISTENING,
  thinking: "M21.7 5.1C29 7 34.5 7.5 37.7 15C40.6 22.6 37.5 29.5 30.7 34C24.9 39.2 17.5 39 11.5 34.2C6.7 30.2 4.4 25.7 6.3 18.9C7.8 11.9 14.7 3.7 21.7 5.1Z",
  speaking: "M22.8 4.5C29.4 8.8 35 7 38.3 13.3C40.5 17.8 37.6 23.8 36.7 28.9C35.4 35.8 30.9 38.1 23.5 37.9C18 37.7 14.9 40.3 10.2 35.3C5 30.5 6.7 24.7 5.2 19.6C3.4 13.5 8.2 12.4 12.8 9.5C16.3 7.4 18.5 1.6 22.8 4.5Z",
};

export type VoicePhase = keyof typeof CONTOURS;

export function VoiceAura({ phase }: { phase: VoicePhase }) {
  const gradientId = useId();

  return (
    <svg className="voice-aura" viewBox="0 0 44 44" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="7" y1="4" x2="37" y2="39" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D4B8F5" />
          <stop offset=".46" stopColor="#996AE1" />
          <stop offset=".76" stopColor="#7040B5" />
          <stop offset="1" stopColor="#C9A0F7" />
        </linearGradient>
      </defs>
      <path d={CONTOURS[phase]} stroke={`url(#${gradientId})`} strokeLinejoin="round" />
    </svg>
  );
}
