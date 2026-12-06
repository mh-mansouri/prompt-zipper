# Microsoft Edge Add-ons listing

Everything to fill in at [Partner Center](https://partner.microsoft.com/dashboard/microsoftedge/public/login), step by step. Most texts and images are the same as for the [Chrome Web Store](README.md). Source for every field and limit: Microsoft's [Publish a Microsoft Edge extension](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/publish-extension) and [Register as a Microsoft Edge extension developer](https://learn.microsoft.com/en-us/microsoft-edge/extensions/publish/create-dev-account) (read 6 December 2026).

**Tested in Edge:** on 6 December 2026, the 0.1.0-beta.5 build loaded in Edge 158 with no changes: the popup shortened a prompt (20 → 10 tokens), the settings page opened, the right-click menu was registered, and the in-page script ran on all four chat sites. Nothing in the manifest needs to change: it has no `update_url` and no "Chrome" in its name or description.

## 1. Register (once, free)

1. Open Partner Center and sign in with a Microsoft account, or with GitHub (Microsoft then creates a Microsoft account for you). Work or school accounts don't work here.
2. Fill in the form:

| Field                  | Value                                                                           |
| ---------------------- | ------------------------------------------------------------------------------- |
| Account country/region | Where you live. It can't be changed later.                                      |
| Account type           | **Individual** (a company account can take weeks and can't be undone)           |
| Publisher display name | Up to 50 characters, shown on the listing. Pick a name you are happy to publish |
| Contact info           | Your details. Microsoft uses them; the listing doesn't show them                |

3. Accept the developer agreement. There is no fee.

## 2. New extension and package

1. On the Overview page, click **Create new extension**.
2. Upload `prompt-zipper-<version>.zip` from the [GitHub releases](https://github.com/mh-mansouri/prompt-zipper/releases), the same file as for the Chrome Web Store. Click **Continue**.

## 3. Availability

| Field      | Value                                                              |
| ---------- | ------------------------------------------------------------------ |
| Visibility | **Public**. Hidden = only people with the link can find it         |
| Markets    | All markets (the default, which also includes markets added later) |

## 4. Properties

| Field           | Value                                                          |
| --------------- | -------------------------------------------------------------- |
| Category        | Productivity                                                   |
| Website         | https://github.com/mh-mansouri/prompt-zipper                   |
| Support contact | https://github.com/mh-mansouri/prompt-zipper/issues/new/choose |
| Mature content  | Leave unticked                                                 |

## 5. Privacy

**Single purpose:** the same text as for Chrome, in [README.md, Privacy tab](README.md#3-privacy-tab).

**Permission justifications:** the same table as for Chrome, with one word changed for `activeTab`:

```text
When the user clicks "Zip selected text", reads the selected text in that tab only, so line breaks are kept (the browser's own copy of a selection drops them).
```

**Remote code:** No. All code is in the package (Manifest V3).

**Data usage:** tick no data types, then certify the disclosures. Nothing leaves the browser.

**Privacy policy URL:** https://github.com/mh-mansouri/prompt-zipper/blob/main/PRIVACY.md

## 6. Store listing (English)

**Description:** the same text as for Chrome, in [README.md, Store listing tab](README.md#2-store-listing-tab) (1572 characters; Edge needs 250 to 10,000). The name and the short description come from the manifest.

| Field                  | Value                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Extension logo         | `.claude-plugin/icon.png` (512 × 512; Edge wants 1:1, at least 128 × 128)                                                                                          |
| Small promotional tile | `promo-tile-440x280.png`                                                                                                                                           |
| Screenshots            | `screenshot-1-popup.png`, `screenshot-2-chat.png`, `screenshot-3-settings.png` (1280 × 800)                                                                        |
| Search terms           | `prompt shortener`, `prompt compression`, `token counter`, `save tokens`, `AI prompts`, `LLM tokens`, `Farsi` (up to 7 terms, 30 characters each, 21 words in all) |

Click **Save draft**. The Store listings status must say **Complete** before you can publish.

## 7. Publish

Paste this into **Notes for certification**, then click **Publish**:

```text
No account is needed. Click the Prompt Zipper icon, paste "I would like you to please write a short summary in order to help my team." and click Zip. For the in-page button, open https://chatgpt.com (works signed out), type the same sentence and press Alt+Z (or click Zip above the message box), then press Enter. For the right-click menu, select text on any page, right-click it and pick "Zip selected text".
```

Microsoft says certification can take up to seven business days.
