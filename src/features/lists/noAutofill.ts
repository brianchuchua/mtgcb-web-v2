// A field called "Name" in a form looks like a person's name to a password manager, which then
// offers the owner's own name for a list. These tell the browser and the common managers
// (1Password, LastPass, Bitwarden) to leave the field alone. Spread into `slotProps.htmlInput`.
export const NO_AUTOFILL = {
  autoComplete: 'off',
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
  'data-form-type': 'other',
} as const;
