import { BubbleMenu, EditorContent } from "@tiptap/react";
import React, { useEffect, useState } from "react";

// Font size of the text box for full page tasks, remembered in the browser
const FONT_SIZE_KEY = "page-font-size";
const DEFAULT_FONT_SIZE = 20;
const MIN_FONT_SIZE = 14;
const MAX_FONT_SIZE = 48;
const FONT_SIZE_STEP = 2;

const TipTap = ({ transcript, editor, format }) => {
  const isPage = format === "page";
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);

  useEffect(() => {
    const saved = Number(localStorage.getItem(FONT_SIZE_KEY));
    if (saved >= MIN_FONT_SIZE && saved <= MAX_FONT_SIZE) {
      setFontSize(saved);
    }
  }, []);

  const changeFontSize = (change) => {
    const next = Math.min(
      MAX_FONT_SIZE,
      Math.max(MIN_FONT_SIZE, fontSize + change)
    );
    setFontSize(next);
    localStorage.setItem(FONT_SIZE_KEY, next);
  };

  // Update editor content if external `transcript` changes
  useEffect(() => {
    if (editor && transcript !== editor.getHTML()) {
      editor.commands.setContent(transcript?.replaceAll("\n", "<br>"));
    }
  }, [transcript, editor]);

  if (!editor) {
    return null;
  }

  return (
    <div
      className={isPage ? "w-full flex-1 min-h-0 flex flex-col" : "w-full m-4"}
    >
      <div className="flex gap-2 text-black">
        <input
          type="color"
          onInput={(event) =>
            editor.chain().focus().setColor(event.target.value).run()
          }
          value={editor.getAttributes("textStyle").color}
          data-testid="setColor"
          className="m-1 border border-black border-solid rounded-md px-[0.4rem] bg-white"
        />
        <button
          onClick={() => editor.chain().focus().setColor("#FF0000").run()}
          className={
            editor.isActive("textStyle", { color: "#FF0000" })
              ? "is-active m-1 border border-black border-solid rounded-md px-[0.4rem]"
              : "m-1 border border-black border-solid rounded-md px-[0.4rem] bg-white"
          }
          data-testid="setRed"
        >
          red
        </button>
        <button
          onClick={() => editor.chain().focus().unsetColor().run()}
          data-testid="unsetColor"
          className="m-1 border border-black border-solid rounded-md px-[0.4rem] bg-white"
        >
          unsetColor
        </button>
        {isPage && (
          <div className="flex items-center gap-1 ml-auto font-sans text-base">
            <button
              type="button"
              onClick={() => changeFontSize(-FONT_SIZE_STEP)}
              disabled={fontSize <= MIN_FONT_SIZE}
              aria-label="Smaller text"
              className="border border-black rounded-md px-3 py-0.5 bg-white disabled:opacity-40"
            >
              A−
            </button>
            <span className="w-8 text-center">{fontSize}</span>
            <button
              type="button"
              onClick={() => changeFontSize(FONT_SIZE_STEP)}
              disabled={fontSize >= MAX_FONT_SIZE}
              aria-label="Larger text"
              className="border border-black rounded-md px-3 py-0.5 bg-white disabled:opacity-40"
            >
              A+
            </button>
          </div>
        )}
      </div>
      <div
        className={`${
          isPage ? "flex-1 min-h-[200px] overflow-auto" : ""
        } border border-gray-300 rounded-md mt-2 text-black`}
      >
        <EditorContent
          editor={editor}
          className={isPage ? "my-2" : "font-Jomolhari text-2xl my-2"}
          style={
            isPage
              ? {
                  fontFamily: "JomolhariPage, Jomolhari, sans-serif",
                  fontSize,
                  lineHeight: 1.6,
                }
              : undefined
          }
        />
      </div>
    </div>
  );
};

export default TipTap;
