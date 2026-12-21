<?php

namespace Kanboard\Plugin\FetchQuest\Controller;

use Kanboard\Controller\BaseController;
use Kanboard\Plugin\FetchQuest\Controller\SettingsController;

/**
 * Serves window.FetchQuestAdmin as an external script (Kanboard's CSP blocks inline script content), set only
 * for an admin. fetchquest.js reads it to decide whether to build the debug badge. Also serves the admin-configured
 * cache window (window.FetchQuestLimits), since the same CSP rule blocks an inline config block too.
 */
class FlagController extends BaseController
{
    public function js()
    {
        $js = $this->userSession->isLogged() && $this->userSession->isAdmin() ? 'window.FetchQuestAdmin = true;' : '';

        $held = (int) $this->configModel->get(SettingsController::HELD, SettingsController::DEFAULT_HELD);
        $lifetimeMs = (int) $this->configModel->get(SettingsController::LIFETIME_MS, SettingsController::DEFAULT_LIFETIME_MS);
        $js .= 'window.FetchQuestLimits = {held: '.$held.', lifetimeMs: '.$lifetimeMs.'};';

        $this->response->withHeader('Content-Type', 'application/javascript; charset=utf-8');
        $this->response->withoutCache();
        $this->response->withBody($js);
        $this->response->send();
    }
}
