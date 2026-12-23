import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export type Answer = { status: number; type: string; body: string };

const HOST = "127.0.0.1";

function address(port: number): string {
  return `http://${HOST}:${port}/`;
}

function plain(status: number, body: string): Answer {
  return { status, type: "text/plain; charset=utf-8", body };
}

// Serves one page at "/", to this machine only. page() is asked on every
// request, so a reload shows the file and the day as they are then. busy() is
// called in place of ready() where another program holds the port.
export function serve(
  port: number,
  page: () => Answer,
  ready: (url: string) => void,
  busy: (url: string) => void,
): void {
  const server = createServer((request, response) => {
    const own = (server.address() as AddressInfo).port;
    // A website that points its own name at 127.0.0.1 would otherwise be able
    // to read the names; its requests carry that name as Host.
    const hosts = [`${HOST}:${own}`, `localhost:${own}`];
    const answer = !hosts.includes(request.headers.host ?? "")
      ? plain(403, "Nur von diesem Rechner aus erreichbar.\n")
      : request.url !== "/"
        ? plain(404, "Diese Seite gibt es nicht.\n")
        : page();
    response.writeHead(answer.status, {
      "Content-Type": answer.type,
      "Cache-Control": "no-store",
    });
    response.end(answer.body);
  });
  server.on("error", (error: NodeJS.ErrnoException) => {
    if (error.code !== "EADDRINUSE") throw error;
    busy(address(port));
  });
  server.listen(port, HOST, () => {
    ready(address((server.address() as AddressInfo).port));
  });
}
