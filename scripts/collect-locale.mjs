import * as fs from 'fs/promises';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const collectLocale = async (pathToLocales, outputDir) => {
	const files = await fs.readdir(pathToLocales);
	const localeXmls = files.filter(fname => fname.startsWith('locales') && fname.endsWith('.xml'));
	const locales = localeXmls.map(xml => xml.slice(8, -4));
	const { 'primary-dialects': primaryDialects } = JSON.parse(await fs.readFile(join(pathToLocales, 'locales.json'), 'utf8'));

	await fs.mkdir(outputDir, { recursive: true });
	await fs.writeFile(join(outputDir, 'supported-locales.json'), JSON.stringify(locales));
	await fs.writeFile(join(outputDir, 'primary-dialects.json'), JSON.stringify(primaryDialects));
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const pathToLocales = `${dirname(fileURLToPath(import.meta.url))}/../modules/locales`;
	const outputDir = `${dirname(fileURLToPath(import.meta.url))}/../data`;
	collectLocale(pathToLocales, outputDir);
}

export default collectLocale;
