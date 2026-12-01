/** The dashboard is a static site served by the API at /admin, so it needs no server of its own. */
export default { output: 'export', basePath: '/admin', trailingSlash: true, images: { unoptimized: true }, reactStrictMode: true };
