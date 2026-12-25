export type CatalogArtist = { id: number; name: string; image: string };
export type CatalogAlbum = {
    id: number;
    title: string;
    cover: string;
    kind: string;
    artist: CatalogArtist;
};
