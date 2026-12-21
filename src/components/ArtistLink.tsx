import ArtistAvatar from "@/components/ArtistAvatar";
import { createContext, useContext } from "react";

export const ArtistContext = createContext<(name: string) => void>(() => {});

export default function ArtistLink({ name, photo }: { name: string; photo?: boolean }) {
  const open = useContext(ArtistContext);
  if (!name || /^(unknown( artist)?|local file|various artists)$/i.test(name)) return <>{name}</>;
  return (
    <span role="link" tabIndex={0} title={"View " + name}
      className="cursor-pointer hover:text-primary hover:underline underline-offset-2 focus-visible:underline"
      onDoubleClick={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); open(name); }}
      onKeyDown={e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          open(name);
        }
      }}>{photo && <ArtistAvatar name={name} className="w-4 h-4 text-[8px] mr-1.5" />}{name}</span>
  );
}
