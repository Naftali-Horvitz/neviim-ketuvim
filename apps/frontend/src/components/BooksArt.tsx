/** The app's illustration: two books and a plant. Decorative. */
export function BooksArt({ width = 300 }: { width?: number }) {
  return (
    <svg
      width={width}
      height={width / 2}
      viewBox="0 0 300 150"
      aria-hidden="true"
      className="books-art"
    >
      <ellipse cx="150" cy="100" rx="125" ry="46" fill="var(--color-tint)" />
      <ellipse cx="95" cy="72" rx="58" ry="40" fill="var(--color-tint)" />
      <rect x="78" y="94" width="150" height="34" rx="7" fill="#C99558" />
      <rect x="86" y="101" width="136" height="19" rx="4" fill="#F6E8D3" />
      <rect x="92" y="58" width="140" height="36" rx="7" fill="#3B66C9" />
      <rect x="100" y="65" width="128" height="21" rx="4" fill="#DCE6FB" />
      <rect x="124" y="58" width="9" height="36" fill="#F2B544" />
      <path
        d="M238 126c-3-34 8-58 34-70"
        fill="none"
        stroke="#3FA66B"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M250 84c-16-5-23-16-21-28 14 2 23 12 21 28zM259 70c2-16 12-23 26-23 0 14-10 23-26 23zM245 106c-16 0-25-9-25-21 14-2 25 7 25 21zM255 95c5-14 16-19 28-16-2 14-14 19-28 16z"
        fill="#5BBF83"
      />
    </svg>
  );
}
