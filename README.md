# lector-normativo-uy

Lector anotado de normativa penal y procesal penal uruguaya, para uso personal. Corre en tu computadora: no hay
cuentas ni servidor público.

## Requisitos

- Node.js 20 o superior (https://nodejs.org)
- git

## Instalar

```bash
git clone https://github.com/deleonclaudio-blip/lector-normativo-uy.git
cd lector-normativo-uy
npm install
```

## Cargar normas desde IMPO

Pegá la dirección de la norma en IMPO (se puede pasar más de una):

```bash
npm run import -- https://www.impo.com.uy/bases/codigo-proceso-penal-2017/19293-2014 https://www.impo.com.uy/bases/codigo-penal/9155-1933
```

Volver a correr el mismo comando actualiza la norma: nunca borra artículos ni tus notas, y avisa si cambió el texto
de un artículo que tenga notas tuyas. La base queda en `data/lector.db` (respaldala: es un solo archivo).

## Usar

```bash
npm run dev
```

y abrí http://127.0.0.1:3000

Búsqueda: todas las palabras deben aparecer; `"frase exacta"`; `imput*` por prefijo; o directo `cpp 266`,
`cp 310 bis`, `ley 19.293`.

## Fuente

Normativa: IMPO – Centro de Información Oficial (https://www.impo.com.uy). Datos reutilizados bajo la Licencia de
Datos Abiertos – Uruguay (Decreto 54/017). Versión no oficial: verificá la vigencia en IMPO antes de citar.

## Desarrollo

- `npm test`: pruebas
- `npm run db:generate`: genera migraciones tras cambiar `src/db/schema.ts`
- Diseño y plan: `replica/`
