import { withBasePath } from "./router";

export type ElementId =
  | "pyro"
  | "hydro"
  | "electro"
  | "cryo"
  | "anemo"
  | "geo"
  | "dendro";

export interface ElementMeta {
  id: ElementId;
  label: string;
  color: string;
  iconUrl: string;
}

export const ELEMENTS: ElementMeta[] = [
  {
    id: "hydro",
    label: "水",
    color: "#488ccb",
    iconUrl: withBasePath("/elements/hydro.svg"),
  },
  {
    id: "pyro",
    label: "火",
    color: "#d6684b",
    iconUrl: withBasePath("/elements/pyro.svg"),
  },
  {
    id: "electro",
    label: "雷",
    color: "#917ce8",
    iconUrl: withBasePath("/elements/electro.svg"),
  },
  {
    id: "cryo",
    label: "冰",
    color: "#63bacd",
    iconUrl: withBasePath("/elements/cryo.svg"),
  },
  {
    id: "anemo",
    label: "风",
    color: "#5ca8a6",
    iconUrl: withBasePath("/elements/anemo.svg"),
  },
  {
    id: "geo",
    label: "岩",
    color: "#d29d5d",
    iconUrl: withBasePath("/elements/geo.svg"),
  },
  {
    id: "dendro",
    label: "草",
    color: "#88b750",
    iconUrl: withBasePath("/elements/dendro.svg"),
  },
];

export function getElementMeta(id: ElementId): ElementMeta {
  return ELEMENTS.find((e) => e.id === id) ?? ELEMENTS[0];
}
