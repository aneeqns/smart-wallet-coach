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

- Use Cloud Auth identities and owner-scoped Cloud rows for synced simulation state; retain local profiles as explicit import sources to avoid data loss.
- Serialize Cloud writes and flush before logout; load Cloud state before enabling writes to prevent fresh defaults overwriting saved progress.
- Sync an owner-scoped display-only account directory after authenticated login; keep browser removal tombstones local so forgetting an entry never deletes a Cloud account.
- Keep educational finance boundaries in a shared browser-safe module used by both coaches; deterministic topic handling before general advice prevents conflicting answers, while the AI system prompt also constrains ordinary coaching.
- Store virtual giving as ordinary simulation expenses through the shared validated giving helper; existing account persistence keeps records scoped to the selected profile without a second ledger or payment system.
- Keep educational zakah-estimate arithmetic in a tested browser-safe module; explicit USD inputs and user-supplied nisab/hawl assumptions prevent simulation balances from implying real obligations.
- Keep personal estimate inputs in page component state only, reset on profile change, and never send them to Cloud, coaching, or virtual giving; this separates sensitive estimates from saved simulation progress.
