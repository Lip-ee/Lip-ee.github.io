# Como o quarto 3D é feito

O site não calcula luz nenhuma: ela é calculada aqui, no Blender (Cycles), e gravada em textura. O navegador só soma os canais.

1. `cena.py` monta o quarto (móveis e luzes) e salva um `.blend`.
2. `assar.py` joga fora as faces que a câmera nunca vê, junta tudo em 2 malhas e grava 9 luzes separadas (sol/lua, ambiente, globo, LEDs, TV, PC, monitores, luminária).
3. `empacotar.py` gera `assets/quarto/` (AVIF, WebP e malhas em inteiros com gzip).

```bash
blender -b --factory-startup -P cena.py -- <modelos> quarto.blend previa.png
blender -b quarto.blend -P assar.py -- assado 2048 144
uv run --no-project --with numpy --with pillow python empacotar.py assado <modelos> ../..
```

`<modelos>` é uma pasta com os itens abaixo, um por pasta: modelo em glTF 1k; textura com `Diffuse.jpg`, `Rough.jpg` e `nor_gl.jpg`.

## Créditos

Tudo do [Poly Haven](https://polyhaven.com), licença CC0 (uso livre):

- Modelos: mid_century_lounge_chair, modern_wooden_cabinet, potted_plant_02, potted_plant_04, desk_lamp_arm_01, steel_frame_shelves_02, side_table_01, Camera_01, ceramic_vase_03, modern_coffee_table_01, Ottoman_01
- Texturas: herringbone_parquet, black_walnut_veneer_01, painted_plaster_wall, curly_teddy_natural

O resto (monitores, PC, videogame, mesa, janela, cubo mágico) foi modelado por código.
