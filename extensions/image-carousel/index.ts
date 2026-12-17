import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { Carousel, type CarouselResult } from "./carousel.ts";
import { collectImages } from "./images.ts";

/**
 * `image_carousel` tool: the agent chooses it when several images should be shown to the user
 * one after another (a folder of screenshots, design variants, before/after shots). The user
 * pages through them in the chat area; the tool returns which image they stopped on.
 */
export default function imageCarousel(pi: ExtensionAPI): void {
  pi.registerTool({
    name: "image_carousel",
    label: "Image carousel",
    description:
      "Show the user several images as a carousel in the terminal: previous/next with the arrow keys, filename and position, and a dot bar. Give `images` (file paths) or a `folder` (its png, jpg, gif and webp files, sorted by name; default: the working directory). Blocks until the user closes it, then reports the last image they viewed.",
    promptSnippet: "Show several images to the user as a navigable carousel",
    promptGuidelines: [
      "Use image_carousel when the user should look through three or more images (a folder of screenshots, design variants, generated results) and compare or pick among them.",
      "Do not use image_carousel for a single image, or when you need to look at the image yourself: read the file instead.",
    ],
    parameters: Type.Object({
      folder: Type.Optional(Type.String({ description: "Folder of images to show; default: the working directory" })),
      images: Type.Optional(Type.Array(Type.String(), { description: "Image file paths, shown in this order" })),
    }),
    executionMode: "sequential",

    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      let paths: string[];
      try {
        paths = collectImages({ folder: params.folder, images: params.images, cwd: ctx.cwd });
      } catch (error) {
        return { content: [{ type: "text", text: `Can't list images: ${error instanceof Error ? error.message : String(error)}` }], details: {} };
      }
      if (!paths.length) return { content: [{ type: "text", text: "No png, jpg, gif or webp images found." }], details: {} };
      if (ctx.mode !== "tui") {
        return { content: [{ type: "text", text: `Interactive display is not available here. ${paths.length} images:\n${paths.join("\n")}` }], details: { paths } };
      }
      const result = await ctx.ui.custom<CarouselResult>((tui, theme, _kb, done) => new Carousel(paths, theme, () => tui.requestRender(), done));
      return {
        content: [{ type: "text", text: `Showed ${paths.length} images; the user closed the carousel on ${paths[result.index]} (${result.index + 1} of ${paths.length}).` }],
        details: { paths, lastIndex: result.index },
      };
    },
  });
}
