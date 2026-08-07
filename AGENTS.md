# AGENTS.md

## Engineering rules

- Do not preserve backward compatibility. Remove obsolete paths instead of
  adding compatibility layers, fallbacks, or migrations.
- Choose the simplest implementation that fully meets the current requirements.
  Avoid speculative abstractions, configuration, and indirection.
- Grow the system in layers. Start from the smallest version that works end to
  end, and add each new capability on top of a product that already works. Never
  trade a working product for unfinished complexity.
- Keep modules modular and concerns clearly separated.
- Prefer established, well-maintained libraries when they reduce overall
  complexity or improve reliability. Do not reimplement common functionality
  without a clear reason.
- Lean on the dependencies already in the project before writing your own
  implementation or adding packages. Do not assume a library lacks a capability
  without checking its documentation and types.
- Make architectural decisions for the long term. Do not accept a stopgap that
  only works for now and is meant to be replaced later.

## Product rules

`PRD.md` is the contract — scope is locked; features may be cut, never added.
The full working rules for this repo are in [`.cursorrules`](.cursorrules). The
four that override everything else:

- **Never publish private content.** The public page carries metadata only.
  Email bodies and deliverables never appear on it.
- **Never fake a fact.** An unfunded wallet shows zero; a relay that refused the
  note is reported as refused. If a field cannot be provisioned for real, remove
  it from the product rather than display it.
- **No evasion framing, anywhere.** What we sell is continuity and isolation —
  an agent that is the same someone every time, never one that looks human.
- **Operationally autonomous, human accountable.** Receiving is automatic;
  spending above a cap needs the creator. An agent is not a legal person.
