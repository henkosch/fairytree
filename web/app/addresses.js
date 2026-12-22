/* Where links lead. */
export const PROJECT = 'https://github.com/henkosch/magic-fairy-tree';
const PUBLIC_PAGE = 'https://henkosch.github.io/magic-fairy-tree/';

/** This page, as others would have to open it. */
export const thisPage = () => location.origin + location.pathname;
/** A page that everybody can open: from a server at home a shared link has to lead to the public one. */
export const openToAll = connection => (connection.can.clips ? PUBLIC_PAGE : thisPage());
