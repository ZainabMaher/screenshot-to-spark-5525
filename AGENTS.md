<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Keep graph layout in `src/atlas/layout.ts` using Dagre with right-to-left ranks (general concept on the right, matching the RTL UI); route waypoints are used only while endpoint positions still match, so dragging remains usable.
- Keep browser preference keys and shortcut interpretation in `src/atlas/preferences.ts`; storage failures must not prevent the canvas from opening.
