import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
  pi.on("message_end", ({ message }) => {
    if (message.role !== "assistant") return;
    const content = message.content.map(block => {
      if (block.type !== "text") return block;
      const text = block.text.replace(
        /^[ \t]*```(?:sh|bash|zsh|shell)[ \t]*\r?\n([^\r\n]+)\r?\n[ \t]*```[ \t]*$/gim,
        (fence, line: string) => {
          const command = line.trim().replace(/^[!$]\s+/, "");
          return !command || command.startsWith("#") ? fence : `! ${command}`;
        },
      );
      return text === block.text ? block : { ...block, text };
    });
    if (content.some((block, i) => block !== message.content[i])) return { message: { ...message, content } };
  });
}
