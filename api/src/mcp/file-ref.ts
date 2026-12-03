/**
 * A file an AI app hands the connector (lot 25): a link to fetch, from a file in the
 * person's conversation (ChatGPT's file inputs give a short-lived `download_url`) or from
 * the web, with the name the app knows it by.
 */
export type FileRef = { link: string; name?: string };
