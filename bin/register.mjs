// `node --import @iserlabs/os-kit/register build.mjs` lets a platform's build script import the kit's
// TypeScript source straight from node_modules.
import { register } from "node:module";

register("./hooks.mjs", import.meta.url);
