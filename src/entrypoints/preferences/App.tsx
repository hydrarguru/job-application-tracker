import { useEffect, useState, type DragEvent, type ReactNode } from 'react';
import { DatabaseZap, Download, FileUp, Trash2, Upload } from 'lucide-react';

import { AppShell } from '@/components/app-shell';
import { useI18n } from '@/components/language';
import { toast } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from '@/components/ui/dialog';
import { importColumns, parseApplications } from '@/lib/import';
import {
	buildCsv,
	buildPdf,
	buildXlsx,
	downloadBlob,
	type ExportFormat,
} from '@/lib/export';
import {
	languagePreference,
	languages,
	localeOf,
	type LanguagePreference,
} from '@/lib/i18n';
import { cn } from '@/lib/utils';
import {
	addJobsToDatabase,
	clearDatabase,
	getJobsFromDatabase,
	getTotalJobs,
} from '@/utils/db';

/* A settings block: heading and hint on the left, controls on the right. */
function Section({
	id,
	title,
	hint,
	danger,
	children,
}: {
	id: string;
	title: string;
	hint: string;
	danger?: boolean;
	children: ReactNode;
}) {
	return (
		<section
			aria-labelledby={id}
			className={cn(
				'flex flex-wrap gap-x-8 gap-y-5 rounded-2xl border bg-surface p-6',
				danger ? 'border-danger-border' : 'border-line'
			)}>
			<div className="flex flex-[1_1_220px] flex-col gap-1.5">
				<h2 id={id} className="font-serif text-[26px] font-normal">
					{title}
				</h2>
				<p className="text-sm leading-normal text-text-3">{hint}</p>
			</div>
			<div className="flex min-w-0 flex-[2_1_360px] flex-col gap-4">
				{children}
			</div>
		</section>
	);
}

const radioCard =
	'flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border px-4 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring';

function LanguageSection() {
	const { t, preference } = useI18n();
	const choose = (value: LanguagePreference) =>
		languagePreference.setValue(value);
	const options: {
		value: LanguagePreference;
		name: string;
		lang?: string;
		hint?: string;
		code?: string;
	}[] = [
		...languages.map(({ value, name }) => ({
			value,
			name,
			lang: value,
			code: value.toUpperCase(),
		})),
		{
			value: 'auto',
			name: t('language.auto'),
			hint: t('language.autoHint'),
		},
	];
	return (
		<Section
			id="pref-lang"
			title={t('language.label')}
			hint={t('preferences.languageHint')}>
			<fieldset className="m-0 flex flex-col gap-2.5 border-0 p-0">
				<legend className="sr-only">{t('language.label')}</legend>
				{options.map((option) => (
					<label
						key={option.value}
						className={cn(
							radioCard,
							preference === option.value
								? 'border-[1.5px] border-lapis bg-tint-lapis-2'
								: 'border-[#d5dde4] bg-surface'
						)}>
						<input
							type="radio"
							name="language"
							value={option.value}
							checked={preference === option.value}
							onChange={() => choose(option.value)}
							className="m-0 size-4.5 accent-lapis focus-visible:outline-none"
						/>
						<span className="flex grow flex-col" lang={option.lang}>
							<span className="text-sm font-medium">
								{option.name}
							</span>
							{option.hint && (
								<span className="text-xs text-text-3">
									{option.hint}
								</span>
							)}
						</span>
						{option.code && (
							<span
								aria-hidden="true"
								className="font-mono text-xs text-text-3">
								{option.code}
							</span>
						)}
					</label>
				))}
			</fieldset>
		</Section>
	);
}

function ImportSection({ onImported }: { onImported: () => void }) {
	const { t } = useI18n();
	const [files, setFiles] = useState<File[]>([]);
	const [dragging, setDragging] = useState(false);
	const [busy, setBusy] = useState(false);
	const [status, setStatus] = useState('');

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		setDragging(false);
		const dropped = Array.from(event.dataTransfer.files);
		if (dropped.length > 0) setFiles(dropped);
	}

	async function handleImport() {
		if (files.length === 0) return;
		setBusy(true);
		try {
			const parsed = await Promise.all(
				files.map(async (file) =>
					parseApplications(file.name, await file.text())
				)
			);
			const jobs = parsed.flatMap((result) => result.jobs);
			const invalid = parsed.reduce(
				(sum, result) => sum + result.invalid,
				0
			);
			if (jobs.length === 0) {
				const message = [
					t('preferences.importEmpty'),
					invalid > 0 &&
						t('preferences.importSkipped', { count: invalid }),
				]
					.filter(Boolean)
					.join(' ');
				setStatus(message);
				toast.error(message);
				return;
			}
			await addJobsToDatabase(jobs);
			const message = [
				t('preferences.imported', { count: jobs.length }),
				invalid > 0 &&
					t('preferences.importSkipped', { count: invalid }),
			]
				.filter(Boolean)
				.join(' ');
			setStatus(message);
			toast.success(message);
			setFiles([]);
			onImported();
		} catch (error) {
			console.error(error);
			setStatus(t('preferences.importFailed'));
			toast.error(t('preferences.importFailed'));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Section
			id="pref-import"
			title={t('preferences.importTitle')}
			hint={t('preferences.importHint')}>
			<label
				onDragOver={(e) => {
					e.preventDefault();
					setDragging(true);
				}}
				onDragLeave={() => setDragging(false)}
				onDrop={handleDrop}
				className={cn(
					'flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-[1.5px] border-dashed border-sky px-6 py-7 text-center has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
					dragging ? 'bg-tint-lapis-3' : 'bg-tint-lapis-2'
				)}>
				<span className="flex size-11 items-center justify-center rounded-xl border border-[#dceaf2] bg-surface text-lapis">
					<FileUp
						aria-hidden="true"
						className="size-5"
						strokeWidth={1.8}
					/>
				</span>
				<span className="text-sm font-medium">
					{t('preferences.dropPrefix')}{' '}
					<span className="text-lapis underline">
						{t('preferences.chooseFile')}
					</span>
				</span>
				<span className="text-xs text-text-3">
					{files.length > 0
						? t('preferences.selectedFile', {
								name: files.map((file) => file.name).join(', '),
							})
						: t('preferences.fileTypes')}
				</span>
				<input
					type="file"
					multiple
					accept=".csv,.json,text/csv,application/json"
					className="sr-only"
					onChange={(e) => {
						setFiles(Array.from(e.target.files ?? []));
						e.target.value = '';
					}}
				/>
			</label>
			<div className="flex flex-col gap-2">
				<span className="text-xs font-medium text-text-2">
					{t('preferences.expectedColumns')}
				</span>
				<div className="flex flex-wrap gap-1.5">
					{importColumns.map((column) => (
						<code
							key={column}
							className="rounded-md border border-line bg-surface px-2 py-0.75 font-mono text-xs text-text-2">
							{column}
						</code>
					))}
				</div>
			</div>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<p role="status" className="text-[13px] text-text-2">
					{status}
				</p>
				<Button
					disabled={files.length === 0 || busy}
					onClick={handleImport}
					className="px-5">
					<Upload strokeWidth={2} /> {t('preferences.import')}
				</Button>
			</div>
		</Section>
	);
}

function ExportSection({ count }: { count: number }) {
	const { t, language } = useI18n();
	const [busy, setBusy] = useState(false);
	const [format, setFormat] = useState<ExportFormat>('csv');
	const [linkText, setLinkText] = useState('');
	const names = {
		csv: t('preferences.exportCsv'),
		xlsx: t('preferences.exportXlsx'),
		pdf: t('preferences.exportPdf'),
	};
	const hints = {
		csv: t('preferences.exportCsvHint'),
		xlsx: t('preferences.exportXlsxHint'),
		pdf: t('preferences.exportPdfHint'),
	};

	async function handleExport() {
		setBusy(true);
		try {
			const jobs = await getJobsFromDatabase();
			if (jobs.length === 0) {
				toast.error(t('preferences.exportEmpty'));
				return;
			}
			const today = new Date().toISOString().slice(0, 10);
			const date = new Date().toLocaleDateString(localeOf(language), {
				year: 'numeric',
				month: 'long',
				day: 'numeric',
			});
			const link = linkText.trim() || t('preferences.pdfLinkDefault');
			const blob =
				format === 'csv'
					? buildCsv(jobs)
					: format === 'xlsx'
						? await buildXlsx(jobs, link)
						: await buildPdf(jobs, {
								title: t('preferences.pdfTitle'),
								subtitle: t('preferences.pdfSubtitle', {
									count: jobs.length,
									date,
								}),
								columns: {
									companyName: t('column.companyName'),
									jobRole: t('column.jobRole'),
									employmentType: t('column.employmentType'),
									jobArea: t('column.jobArea'),
									applicationLink: t(
										'column.applicationLink'
									),
									appliedDate: t('column.appliedDate'),
								},
								employment: {
									full: t('employment.full'),
									part: t('employment.part'),
								},
								page: t('preferences.pdfPage'),
								linkText: link,
							});
			downloadBlob(blob, `job-applications-${today}.${format}`);
			toast.success(t('preferences.exported', { count: jobs.length }));
		} catch (error) {
			console.error(error);
			toast.error(t('preferences.exportFailed'));
		} finally {
			setBusy(false);
		}
	}

	return (
		<Section
			id="pref-export"
			title={t('preferences.exportTitle')}
			hint={t('preferences.exportHint')}>
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="export-format">
					{t('preferences.exportFormat')}
				</Label>
				<div className="flex flex-wrap gap-3">
					<select
						id="export-format"
						value={format}
						onChange={(event) =>
							setFormat(event.target.value as ExportFormat)
						}
						aria-describedby="export-format-hint"
						className="h-10 min-w-0 flex-1 rounded-[10px] border border-input bg-surface px-3 text-sm text-ink focus-visible:border-lapis focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
						{(Object.keys(names) as ExportFormat[]).map((value) => (
							<option key={value} value={value}>
								{names[value]}
							</option>
						))}
					</select>
					<Button
						variant="outline"
						disabled={count === 0 || busy}
						onClick={handleExport}
						className="px-4">
						<Download strokeWidth={2} /> {t('preferences.export')}
					</Button>
				</div>
				<span id="export-format-hint" className="text-xs text-text-3">
					{hints[format]}
				</span>
			</div>
			{format !== 'csv' && (
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="pdf-link-text">
						{t('preferences.pdfLinkText')}
					</Label>
					<Input
						id="pdf-link-text"
						value={linkText}
						placeholder={t('preferences.pdfLinkDefault')}
						onChange={(event) => setLinkText(event.target.value)}
					/>
				</div>
			)}
		</Section>
	);
}

function ClearSection({
	count,
	onCleared,
}: {
	count: number;
	onCleared: () => void;
}) {
	const { t } = useI18n();
	const [open, setOpen] = useState(false);
	const [understood, setUnderstood] = useState(false);
	const stored = t('preferences.storedCount', { count });

	async function handleClear() {
		try {
			await clearDatabase();
			toast.success(t('preferences.cleared'));
			onCleared();
		} catch (error) {
			console.error(error);
			toast.error(t('preferences.clearFailed'));
		}
		setOpen(false);
	}

	const [before, after] = t('preferences.clearDialogText', {
		stored: '{stored}',
	}).split('{stored}');

	return (
		<Section
			id="pref-clear"
			title={t('preferences.clearTitle')}
			hint={t('preferences.clearHint')}
			danger>
			<div className="flex flex-wrap items-center justify-between gap-4">
				<div className="flex items-center gap-3">
					<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-tint-orange-2 text-danger">
						<DatabaseZap
							aria-hidden="true"
							className="size-4.5"
							strokeWidth={1.8}
						/>
					</span>
					<div className="flex flex-col">
						<span className="text-sm font-medium">{stored}</span>
						<span className="text-xs text-text-3">
							{t('preferences.cannotUndo')}
						</span>
					</div>
				</div>
				<Button
					variant="soft-destructive"
					className="border border-danger-border bg-surface px-4.5"
					disabled={count === 0}
					onClick={() => {
						setUnderstood(false);
						setOpen(true);
					}}>
					<Trash2 strokeWidth={1.8} /> {t('preferences.clearButton')}
				</Button>
			</div>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent
					role="alertdialog"
					className="max-w-105 gap-4 rounded-2xl p-5.5">
					<div className="flex items-start gap-3.5">
						<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-tint-orange-2 text-danger">
							<DatabaseZap
								aria-hidden="true"
								className="size-4.5"
								strokeWidth={1.8}
							/>
						</span>
						<div className="flex flex-col gap-1">
							<DialogTitle className="text-[26px]">
								{t('preferences.clearDialogTitle')}
							</DialogTitle>
							<DialogDescription>
								{before}
								<strong className="font-semibold text-ink">
									{stored}
								</strong>
								{after}
							</DialogDescription>
						</div>
					</div>
					<label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#d5dde4] px-3.5 py-3 text-sm font-medium">
						<input
							type="checkbox"
							checked={understood}
							onChange={(e) => setUnderstood(e.target.checked)}
							className="m-0 size-4.5 accent-danger"
						/>
						{t('preferences.clearConfirm')}
					</label>
					<div className="flex flex-wrap justify-end gap-2">
						<DialogClose asChild>
							<Button variant="outline" className="px-4.5">
								{t('preferences.cancel')}
							</Button>
						</DialogClose>
						<Button
							variant="destructive"
							className="px-4.5"
							disabled={!understood}
							onClick={handleClear}>
							{t('preferences.clearButton')}
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</Section>
	);
}

export default function App() {
	const { t } = useI18n();
	const [count, setCount] = useState(0);
	const loadCount = () => getTotalJobs().then(setCount);

	useEffect(() => {
		loadCount();
	}, []);

	return (
		<AppShell
			current="preferences"
			eyebrow={t('preferences.eyebrow')}
			title={t('preferences.title')}
			narrow>
			<LanguageSection />
			<ImportSection onImported={loadCount} />
			<ExportSection count={count} />
			<ClearSection count={count} onCleared={loadCount} />
		</AppShell>
	);
}
