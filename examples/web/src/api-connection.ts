// Each SDK connection needs a fresh session on the running TS Worker.
export function requestApiConnection(control: MessagePort) {
  return new Promise<{ pipe: string } | null>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timeout = setTimeout(() => {
      port1.close();
      resolve(null);
    }, 5000);
    port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      port1.close();
      resolve(data);
    };
    control.postMessage(null, [port2]);
  });
}
