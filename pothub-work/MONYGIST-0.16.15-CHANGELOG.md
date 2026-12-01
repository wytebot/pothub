# MonyGist 0.16.15

- Vercel Backend: fixed "You cannot change the key of a Sensitive Environment Variable" when editing/rotating. Updates no longer send the key, and the name field is locked while editing. To rename a variable, create the new one and delete the old one.
