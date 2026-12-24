/* What somebody typed into the form, as the server wants it (POST api/mqtt). */

const PLAIN = 1883; // the usual ports of a broker
const ENCRYPTED = 8883;

/** People copy addresses with everything around them: "mqtt://192.0.2.10:1883" is an address and a port. The port
 * after http:// is that of a website, and not what is wanted here. */
export function addressIn(text) {
  const [, scheme = '', rest] = /^(?:(\w+):\/\/)?([^/]*)/.exec(text.trim());
  const [, name, port] = /^(\[.*\]|[^:]*):(\d+)$/.exec(rest) ?? [null, rest];
  const isWebsite = /^http/i.test(scheme);
  return { address: name.replace(/^\[|\]$/g, ''), ...(port && !isWebsite && { port: Number(port) }) };
}
/** The port that goes with it, unless somebody chose one of their own. */
export function portFor(encrypted, port) {
  if (![PLAIN, ENCRYPTED].includes(port)) return port;
  return encrypted ? ENCRYPTED : PLAIN;
}
/** `form`: { address, port, tls, name, password, language }. Without a word about the password the server keeps the
 * one it has; without a name there is none. */
export function toSend({ address, port, name, password, ...rest }) {
  const secret = password || (name.trim() ? undefined : null);
  return {
    on: true,
    automatic: false,
    port: Number(port),
    ...addressIn(address),
    name: name.trim(),
    ...rest,
    ...(secret !== undefined && { password: secret }),
  };
}
