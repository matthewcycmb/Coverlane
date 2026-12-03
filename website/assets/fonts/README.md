# Website font

Figtree is the self-hosted, open-source visual alternative to Spotify Mix used throughout Coverlane's website. It is not Spotify's proprietary typeface. After comparing Figtree, Archivo and the previous DM Sans with the live Spotify player, Figtree was selected for its closer UI proportions and geometric letterforms.

- Source: [Figtree by Erik Kennedy](https://github.com/erikdkennedy/figtree), distributed through [Google Fonts](https://github.com/google/fonts/tree/main/ofl/figtree).
- Downloaded from the Google Fonts CSS API / `fonts.gstatic.com`, version 9.
- Variable weight range: 300–900.
- Normal and italic faces, with separate Latin and Latin Extended subsets.
- License: `Figtree-LICENSE.txt` (SIL Open Font License 1.1).

`website/fonts.css` defines the shared family. The player bundles that stylesheet, and the static website styles import it. Preload the normal Latin subset only (20,184 bytes); the browser loads other subsets and italics when needed. Characters outside the Latin coverage, including Korean artist names, use the device's system fallback.

The shared hierarchy uses 400 for song titles and body text, 700 for controls and section headings, and 800 for large page/artist titles. Section headings use -0.02em tracking and large titles -0.025em to approximate Spotify Mix Title's tighter proportions. Compact navigation and metadata retain smaller responsive sizes; mobile text inputs stay at least 16px.

The retired DM Sans files and license remain available for previously cached stylesheets. New pages only request Figtree; visitors never contact an external font provider.
