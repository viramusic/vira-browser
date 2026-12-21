import ArtistAvatar from "@/components/ArtistAvatar";
import { createContext, Fragment, useContext } from "react";
import { mainArtist, splitArtists } from "@/lib/artists";

export const ArtistContext = createContext<(name: string) => void>(() => {});

const NOT_AN_ARTIST = /^(unknown( artist)?|local file|various artists)$/i;

/** A song's artists, each one a link to their own page: "Drake, Future" is two links. */
export default function ArtistLink({ name, photo }: { name: string; photo?: boolean }) {
  const open = useContext(ArtistContext);
  if (!name || NOT_AN_ARTIST.test(name)) return <>{name}</>;
  const artists = splitArtists(name);
  return (
    <>
      {photo && <ArtistAvatar name={mainArtist(name)} className="w-4 h-4 text-[8px] mr-1.5" />}
      {artists.map((artist, i) => (
        <Fragment key={artist}>
          {i > 0 && ", "}
          <span
            role="link"
            tabIndex={0}
            title={"View " + artist}
            className="cursor-pointer hover:text-primary hover:underline underline-offset-2 focus-visible:underline"
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              open(artist);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                e.stopPropagation();
                open(artist);
              }
            }}
          >
            {artist}
          </span>
        </Fragment>
      ))}
    </>
  );
}
