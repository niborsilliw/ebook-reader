-- "Explore further": a note the reader brought back from another AI. It is a
-- highlight row like any other, but drawn as a pencil tick in the margin
-- instead of a colour over the text.
alter table public.highlights drop constraint highlights_color_check;
alter table public.highlights add constraint highlights_color_check
  check (color in ('yellow', 'green', 'blue', 'pink', 'pencil'));
