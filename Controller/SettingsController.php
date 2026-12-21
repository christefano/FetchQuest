<?php

namespace Kanboard\Plugin\FetchQuest\Controller;

use Kanboard\Controller\BaseController;

/**
 * The FetchQuest settings page. Admins only (see Plugin.php). Lets an admin adjust the prefetch
 * cache window (page count, seconds) per install. Prefetching itself always stays on; this only
 * changes how many pages it holds and for how long.
 */
class SettingsController extends BaseController
{
    const HELD = 'fetchquest_held';
    const LIFETIME_MS = 'fetchquest_lifetime_ms';

    const DEFAULT_HELD = 5;
    const DEFAULT_LIFETIME_MS = 30000;

    const MIN_HELD = 1;
    const MAX_HELD = 20;
    const MIN_LIFETIME_S = 5;
    const MAX_LIFETIME_S = 300;

    public function index()
    {
        $this->response->html($this->helper->layout->config('FetchQuest:settings/index', array(
            'title' => t('Settings').' &gt; FetchQuest',
            'held' => (int) $this->configModel->get(self::HELD, self::DEFAULT_HELD),
            'lifetime_s' => (int) ($this->configModel->get(self::LIFETIME_MS, self::DEFAULT_LIFETIME_MS) / 1000),
            'min_held' => self::MIN_HELD, 'max_held' => self::MAX_HELD,
            'min_lifetime_s' => self::MIN_LIFETIME_S, 'max_lifetime_s' => self::MAX_LIFETIME_S,
        )));
    }

    public function save()
    {
        $this->checkCSRFForm();
        $values = $this->request->getValues();
        $held = self::clamp((int) ($values['held'] ?? self::DEFAULT_HELD), self::MIN_HELD, self::MAX_HELD);
        $lifetimeS = self::clamp((int) ($values['lifetime_s'] ?? self::DEFAULT_LIFETIME_MS / 1000), self::MIN_LIFETIME_S, self::MAX_LIFETIME_S);

        if ($this->configModel->save(array(self::HELD => $held, self::LIFETIME_MS => $lifetimeS * 1000))) {
            $this->flash->success(t('Settings saved successfully.'));
        } else {
            $this->flash->failure(t('Unable to save your settings.'));
        }

        $this->response->redirect($this->helper->url->to('SettingsController', 'index', array('plugin' => 'FetchQuest')));
    }

    private static function clamp(int $value, int $min, int $max): int
    {
        return max($min, min($max, $value));
    }
}
