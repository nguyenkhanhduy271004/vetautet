import { View } from "react-native";
import { Row, Text } from "./ui";

const MARKER = /^(\s*)(?:[-*•+]|(\d+)[.)])\s+/;

/** The assistant's reply: paragraphs, "- " / "1. " lists and **bold**. */
export function ChatText({ text }: { text: string }) {
  return (
    <View style={{ gap: 4 }}>
      {text
        .trim()
        .split("\n")
        .map((line, i) => {
          if (!line.trim()) return <View key={i} style={{ height: 4 }} />;
          const marker = MARKER.exec(line);
          if (!marker)
            return (
              <Text key={i} selectable>
                {inline(line.replace(/^#{1,6}\s+/, ""))}
              </Text>
            );
          return (
            <Row key={i} gap={8} align="flex-start" style={{ paddingLeft: marker[1] ? 16 : 0 }}>
              <Text>{marker[2] ? `${marker[2]}.` : "•"}</Text>
              <Text selectable style={{ flex: 1 }}>
                {inline(line.slice(marker[0].length))}
              </Text>
            </Row>
          );
        })}
    </View>
  );
}

function inline(line: string) {
  return line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? (
      <Text key={i} v="bodyStrong">
        {part.slice(2, -2)}
      </Text>
    ) : (
      part
    ),
  );
}
