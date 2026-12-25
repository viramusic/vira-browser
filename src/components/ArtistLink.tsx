import ArtistAvatar from "@/components/ArtistAvatar";
import type { CatalogAlbum } from "@/lib/catalog";
import { createContext, Fragment, useContext } from "react";
import { cleanArtistName, mainArtist, splitArtists } from "@/lib/artists";

/** Opens an artist's page. The id picks the right one when several share a name. */
export const ArtistContext = createContext<(name: string, id?: number) => void>(() => {});
export const AlbumContext = createContext<(album: CatalogAlbum) => void>(() => {});

const NOT_AN_ARTIST = /^(unknown( artist)?|local file|various artists)$/i;

/** A song's artists, each one a link to their own page: "Drake, Future" is two links. */
export default function ArtistLink({ name, photo }: { name: string; photo?: boolean }) {
  const open = useContext(ArtistContext);
  const display = cleanArtistName(name);
  if (!display || NOT_AN_ARTIST.test(display)) return <>{display}</>;
  const artists = splitArtists(display);
  return (
    <>
      {photo && <ArtistAvatar name={mainArtist(display)} className="w-4 h-4 text-[8px] mr-1.5" />}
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
