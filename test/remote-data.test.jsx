import '@testing-library/jest-dom'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { getAllByRole, getByRole, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { applyAdditionalJestTweaks } from './utils/common';
import { installMockedXHR, uninstallMockedXHR, installUnhandledRequestHandler } from './utils/xhr-mock';
import Container from '../src/js/components/container';
import { renderWithProviders } from './utils/render';
import schema from './fixtures/schema.json';
import localStorage100Items from './fixtures/local-storage-100-items.json';
import modernLanguageAssociationStyle from './fixtures/modern-language-association.xml';
import natureStyle from './fixtures/nature.xml';
import stylesJson from './fixtures/styles.json';
import turabianNotesBibStyle from './fixtures/turabian-notes-bibliography.xml';
import chicagoNotesBibStyle from './fixtures/chicago-notes-bibliography-subsequent-author-title-17th-edition.xml'

import CSL from 'citeproc';
window.CSL = CSL;

applyAdditionalJestTweaks();

describe('Remote Data', () => {
	const handlers = [];
	const server = setupServer(...handlers)

	beforeAll(() => {
		installUnhandledRequestHandler(server);
		installMockedXHR();
	});

	beforeEach(() => {
		window.jsdom.reconfigure({ url: 'http://localhost/d3b2fbdeadff4a00aecd048451a962b9' });
		server.use(
			http.get('https://api.zotero.org/schema', () => {
				return HttpResponse.json(schema);
			})
		);
		server.use(
			http.get('https://www.zotero.org/styles-files/styles.json', () => {
				return HttpResponse.json(stylesJson);
			}),
		);
		server.use(
			http.get('https://www.zotero.org/styles/nature', () => {
				return HttpResponse.text(natureStyle, {
					headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
				});
			}),
		);
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', () => {
				return HttpResponse.json({
					"title": "my items",
					"citationStyle": "nature",
					"items": [
						...localStorage100Items.slice(10, 20),
					],
				});
			}),
		);
		localStorage.setItem(
			'zotero-bib-items',
			JSON.stringify(localStorage100Items.slice(0, 5)) // improve performance by using a small slice
		);
		localStorage.setItem('zotero-bib-title', 'hello world');
	});

	afterEach(() => server.resetHandlers());

	afterAll(() => {
		uninstallMockedXHR();
		server.close();
	});

	test('Displays remote bibliography', async () => {
		jest.spyOn(history, 'replaceState');
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });

		const bib = await screen.findByRole('region', { name: 'Bibliography' });
		expect(bib).toHaveTextContent(/1\.Lefkowitz, R\. J\. Identification of adenylate cyclase-coupled beta-adrenergic receptors with radiolabeled beta-adrenergic antagonists\./);
		await user.click(screen.getByRole('button', { name: 'Edit Bibliography' }));
		const dialog = await screen.findByRole('dialog', { name: 'Clear existing bibliography?' });
		expect(dialog).toHaveTextContent(/There is an existing bibliography with 5 entries in the editor\. If you continue, the existing bibliography will be replaced with this one\./);
		await user.click(getByRole(dialog, 'button', { name: 'Continue' }));
		expect(history.replaceState).toHaveBeenCalledWith(null, null, '/');
	});

	test('Asks to confirm replacing items added in another tab after the remote bibliography was opened', async () => {
		localStorage.setItem('zotero-bib-items', JSON.stringify([]));
		jest.spyOn(history, 'replaceState');
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });

		const itemsAddedInAnotherTab = localStorage100Items.slice(0, 1);
		localStorage.setItem('zotero-bib-items', JSON.stringify(itemsAddedInAnotherTab));
		await user.click(screen.getByRole('button', { name: 'Edit Bibliography' }));
		const dialog = await screen.findByRole('dialog', { name: 'Clear existing bibliography?' });
		expect(dialog).toHaveTextContent(/There is an existing bibliography with 1 entry in the editor\./);
		await user.click(getByRole(dialog, 'button', { name: 'Cancel' }));
		expect(history.replaceState).not.toHaveBeenCalled();
		expect(JSON.parse(localStorage.getItem('zotero-bib-items'))).toEqual(itemsAddedInAnotherTab);
	});

	test('Looks up the style name for renamed styles', async () => {
		jest.spyOn(history, 'replaceState');
		let hasFetchedRenamedStyle = false;
		let hasFetchedParentStyle = false;
		server.use(
			http.get('https://www.zotero.org/styles/chicago-notes-bibliography-subsequent-author-title-17th-edition', () => {
				hasFetchedParentStyle = true;
				return HttpResponse.text(chicagoNotesBibStyle, {
					headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
				});
			}),
		);
		server.use(
			http.get('https://www.zotero.org/styles/turabian-notes-bibliography', () => {
				hasFetchedRenamedStyle = true;
				return HttpResponse.text(turabianNotesBibStyle, {
					headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
				});
			}),
		);
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', () => {
				return HttpResponse.json({
					"title": "bib in legacy style",
					"citationStyle": "turabian-fullnote-bibliography",
					"items": [
						...localStorage100Items.slice(10, 20),
					],
				});
			}),
		);
		renderWithProviders(<Container />);
		const user = userEvent.setup();
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });
		await user.click(screen.getByRole('button', { name: 'Edit Bibliography' }));
		const dialog = await screen.findByRole('dialog', { name: 'Clear existing bibliography?' });
		await user.click(getByRole(dialog, 'button', { name: 'Continue' }));
		expect(history.replaceState).toHaveBeenCalledWith(null, null, '/');
		expect(hasFetchedRenamedStyle).toBe(true);
		expect(hasFetchedParentStyle).toBe(true);
	});

	test('Renders an empty item in the remote bibliography as the Zotero client does', async () => {
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', () => {
				return HttpResponse.json({
					"title": "my items",
					"citationStyle": "nature",
					"items": [
						...localStorage100Items.slice(10, 12),
						{ key: 'EMPTYITM', version: 0, itemType: 'book', tags: [], creators: [] },
					],
				});
			}),
		);
		renderWithProviders(<Container />);
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });

		const bib = await screen.findByRole('region', { name: 'Bibliography' });
		await waitFor(() => expect(bib.querySelectorAll('.csl-entry')).toHaveLength(3));
		expect(bib.querySelectorAll('.csl-entry')[2].textContent.trim()).toBe('3.');
		expect(bib).not.toHaveTextContent('Untitled');
	});

	// MLA renders nothing for a presentation that only has a date, so it gets no entry
	const itemsWithLeftOutEntry = [
		...localStorage100Items.slice(10, 12),
		{ key: '23456789', version: 0, itemType: 'presentation', date: '2020-01-02', tags: [], creators: [] },
		localStorage100Items[12],
	];

	const renderRemoteMLABibliography = async items => {
		server.use(
			http.get('https://www.zotero.org/styles/modern-language-association', () => {
				return HttpResponse.text(modernLanguageAssociationStyle, {
					headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
				});
			}),
		);
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', () => {
				return HttpResponse.json({ "title": "my items", "citationStyle": "modern-language-association", items });
			}),
		);
		renderWithProviders(<Container />);
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });
	};

	test('Embeds data for every remote item in item order', async () => {
		await renderRemoteMLABibliography(itemsWithLeftOutEntry);

		const bib = await screen.findByRole('region', { name: 'Bibliography' });
		await waitFor(() => expect(bib.querySelectorAll('.csl-entry')).toHaveLength(3));
		const embeddedKeys = [...document.querySelectorAll('script[type="application/vnd.zotero.data+json"]')]
			.map(script => JSON.parse(script.textContent).key);
		expect(embeddedKeys).toEqual(itemsWithLeftOutEntry.map(item => item.key));
	});

	test('Shows an entry left out of a remote bibliography as an error entry once it is edited', async () => {
		await renderRemoteMLABibliography(itemsWithLeftOutEntry);
		const user = userEvent.setup();

		await user.click(screen.getByRole('button', { name: 'Edit Bibliography' }));
		const dialog = await screen.findByRole('dialog', { name: 'Clear existing bibliography?' });
		await user.click(getByRole(dialog, 'button', { name: 'Continue' }));

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		await waitFor(() => expect(getAllByRole(bibliography, 'listitem', { name: 'Citation' })).toHaveLength(4));
		const errorCitations = getAllByRole(bibliography, 'listitem', { name: 'Citation' })
			.filter(citation => citation.classList.contains('error'));
		expect(errorCitations).toHaveLength(1);
	});

	const unavailable = () => new HttpResponse('Service Unavailable', { status: 503 });
	const respondWithMLAStyle = () => HttpResponse.text(modernLanguageAssociationStyle, {
		headers: { 'Content-Type': 'application/vnd.citationstyles.style+xml' },
	});

	test('Shows the remote bibliography in the default style if its style fails to load', async () => {
		localStorage.removeItem('zotero-bib-citation-style');
		server.use(
			http.get('https://www.zotero.org/styles/chicago-shortened-notes-bibliography', unavailable),
			http.get('https://www.zotero.org/styles/modern-language-association', respondWithMLAStyle),
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', () => {
				return HttpResponse.json({
					"title": "my items",
					"citationStyle": "chicago-shortened-notes-bibliography",
					"items": localStorage100Items.slice(10, 20),
				});
			}),
		);
		renderWithProviders(<Container />);
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });

		const bib = screen.getByRole('region', { name: 'Bibliography' });
		expect(bib.querySelector('.csl-entry')).toHaveTextContent('Akamatsu, N., et al. “Increase in Acetyl CoA Synthetase Activity after Phenobarbital Treatment.” Biochemical Pharmacology, vol. 24, no. 18, Sep. 1975, pp. 1725–27. PubMed, https://doi.org/10.1016/0006-2952(75)90013-1.');
		expect(screen.getByRole('status', {
			name: 'Failed to load the citation style. Showing MLA Handbook 9th edition (in-text citations) instead.'
		})).toBeInTheDocument();
		expect(window.location.pathname).toBe('/d3b2fbdeadff4a00aecd048451a962b9');
		expect(localStorage.getItem('zotero-bib-citation-style')).toBeNull();
	});

	test('Shows the remote bibliography if the list of styles fails to load', async () => {
		localStorage.removeItem('zotero-bib-extra-citation-styles');
		let hasRequestedStylesData = false;
		server.use(
			http.get('https://www.zotero.org/styles-files/styles.json', () => {
				hasRequestedStylesData = true;
				return unavailable();
			}),
		);
		renderWithProviders(<Container />);
		await screen.findByRole('progressbar');
		await waitFor(() => {
			expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
		}, { timeout: 3000 });

		expect(hasRequestedStylesData).toBe(true);
		expect(screen.getByRole('region', { name: 'Bibliography' })).toHaveTextContent(/1\.Lefkowitz, R\. J\. Identification of adenylate cyclase-coupled beta-adrenergic receptors with radiolabeled beta-adrenergic antagonists\./);
		expect(window.location.pathname).toBe('/d3b2fbdeadff4a00aecd048451a962b9');
		expect(screen.queryByRole('status')).not.toBeInTheDocument();
	});

	test.each([
		['fails to load', unavailable],
		['has no items', () => HttpResponse.json({ "title": "my items" })],
	])('Opens the local bibliography if the remote bibliography %s', async (_, respondWithRemoteData) => {
		localStorage.removeItem('zotero-bib-citation-style');
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', respondWithRemoteData),
			http.get('https://www.zotero.org/styles/modern-language-association', respondWithMLAStyle),
		);
		renderWithProviders(<Container />);

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		expect(getAllByRole(bibliography, 'listitem', { name: 'Citation' })).toHaveLength(5);
		expect(screen.getByRole('textbox', { name: 'Bibliography Title' })).toHaveTextContent('hello world');
		expect(screen.getByRole('status', { name: 'Failed to load citations by id' })).toBeInTheDocument();
		expect(window.location.pathname).toBe('/');
	});

	test('Opens the local bibliography if a pre-rendered remote bibliography fails to load', async () => {
		localStorage.removeItem('zotero-bib-citation-style');
		server.use(
			http.get('http://localhost/store/d3b2fbdeadff4a00aecd048451a962b9', unavailable),
			http.get('https://www.zotero.org/styles/modern-language-association', respondWithMLAStyle),
		);
		renderWithProviders(<Container hydrateItemsCount={ 10 } />);

		const bibliography = await screen.findByRole('list', { name: 'Bibliography' }, { timeout: 3000 });
		expect(getAllByRole(bibliography, 'listitem', { name: 'Citation' })).toHaveLength(5);
		expect(window.location.pathname).toBe('/');
	});
});
