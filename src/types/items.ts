export interface ItemEffects {
  energy?: number;
  sweat?: number;
  block?: number;
  contempt?: number;
  witness?: number;
  jury?: number;
  draw?: number;
  discardHandAndDraw?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  effects: ItemEffects;
}
