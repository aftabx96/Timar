# Diagram generator

Draws the state chart, class and component diagrams, and builds the test case Word file (`tc-docx.cjs`). Each script describes the diagram (states, classes, components and the lines between them), lays it out with ELK and writes a draw.io file with exact positions; `render.mjs` turns draw.io files into PNGs with mxGraph in headless Chrome.

Setup once, in this folder: `npm init -y && npm i elkjs@0.9.3 mxgraph@4.2.2 playwright`.

```
node states.cjs ../state-chart-diagrams
node classes.cjs ../class-diagram
node components.cjs ../component-diagrams
node render.mjs ../state-chart-diagrams/*.drawio ../class-diagram/*.drawio ../component-diagrams/*.drawio
```

You can also edit the `.drawio` files by hand in draw.io; just note that running a script again overwrites that diagram.
